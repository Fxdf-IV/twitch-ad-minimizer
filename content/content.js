// Twitch Ad Minimizer - content script
//
// Assim que um AD comeca: muta o anuncio e manda ele pro cantinho do player.
//
// Dois modos, escolhidos automaticamente conforme o tipo de ad:
//
//   swap     A Twitch manteve a stream rodando num mini-player
//            ("picture-by-picture"). A stream assume a area principal e o AD
//            vira o quadradinho no canto.
//   minimize A Twitch interrompeu a stream. Nao ha video ao vivo pra promover,
//            entao o AD vai pro canto do mesmo jeito e a area principal recebe
//            um aviso de que a stream ja volta.
//
// Posicionamento: tudo e position:fixed, ancorado no retangulo do "palco" (o
// container do video do player), publicado em variaveis CSS no <html>. Isso
// existe porque o mini-player da stream vive FORA do elemento do player --
// a Twitch renderiza ele na coluna do chat --, entao nao da pra resolver com
// position:absolute dentro do player nem reparentando o no (o React da Twitch
// desfaz).
//
// Debug: o checkbox "Mostrar painel de diagnostico" no popup, ou
// localStorage.setItem("tam-debug", "1") pra ligar so nesta aba. Com ele o
// console mostra o que foi detectado a cada ad e o painel aparece na tela.

(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;

  const DEFAULTS = {
    enabled: true,
    corner: "tr", // tr | tl | br | bl
    size: 22, // largura do mini-player do AD, em % da largura do palco
    unmuteStream: false, // tirar o mudo da stream ao vivo durante o AD
    liveDuringAd: true, // abrir o player de embed da Twitch durante o AD
    debug: false, // painel de diagnostico na tela
  };

  let settings = { ...DEFAULTS };

  // A Twitch troca esses seletores de vez em quando. Quando a deteccao parar
  // de funcionar, e aqui que se mexe: basta adicionar o seletor novo na lista.
  const AD_SIGNAL_SELECTORS = [
    '[data-a-target="video-ad-label"]',
    '[data-a-target="video-ad-countdown"]',
    '[data-a-target="ad-countdown-text"]',
    '[data-a-target="player-ad-overlay"]',
    '[data-a-target="player-ad-notice"]',
    '[data-test-selector="sad-overlay"]',
    '[data-test-selector="ad-banner-default-text"]',
    ".player-ad-notice",
    ".video-player__ad-container",
    ".persistent-player__ad-container",
  ];

  const PBYP_SELECTORS = [
    '[data-a-target="pbyp-player-instance"]',
    '[data-a-target="pbyp-player"]',
    '[data-test-selector="picture-by-picture-player"]',
    ".picture-by-picture-player",
    ".pbyp-player",
  ];

  const PLAYER_SELECTORS = [
    '[data-a-target="video-player"]',
    ".video-player",
    ".persistent-player",
  ];

  const COUNTDOWN_SELECTORS = [
    '[data-a-target="video-ad-countdown"]',
    '[data-a-target="ad-countdown-text"]',
  ];

  const PLACEHOLDER_CLASS = "tam-placeholder";

  let state = {
    adActive: false,
    mode: null, // "swap" | "minimize"
    player: null,
    stage: null, // container do video principal: define o retangulo de tudo
    adVideo: null,
    adVideoWasMuted: false, // estado de mute antes do ad, pra devolver depois
    streamBox: null,
    streamVideo: null, // video da live quando ele deve ficar sem mudo
    placeholder: null,
    liveFrame: null,
    liveFrameState: "off", // off | loading | live | blocked
    userCollapsed: false, // true quando o usuario clica no AD pra desfazer
  };

  let muteTimer = null;
  let trackingRect = false;
  let debugPanel = null;
  let liveFrameTimer = null;

  // ------------------------------------------------------------------ debug

  // Duas fontes: a preferencia salva (vale em todas as abas, e o que o popup
  // liga) e a chave de localStorage, que liga so nesta aba -- util pra
  // diagnosticar sem mexer na configuracao de quem esta usando.
  const localDebug = () => {
    try {
      return localStorage.getItem("tam-debug") === "1";
    } catch {
      return false;
    }
  };

  const isDebug = () => settings.debug || localDebug();

  // O X do painel precisa desligar as duas fontes, senao o painel volta no
  // tick seguinte por causa da que sobrou.
  const closeDebug = () => {
    settings.debug = false;
    try {
      localStorage.removeItem("tam-debug");
    } catch {
      /* storage bloqueado: resta a preferencia salva */
    }
    api.storage.sync.set({ debug: false });
    debugPanel?.remove();
    debugPanel = null;
  };

  // console.warn, nao log: o filtro padrao do DevTools esconde log/info e a
  // mensagem some justamente de quem esta tentando diagnosticar.
  const log = (...args) => {
    if (isDebug()) console.warn("[twitch-ad-minimizer]", ...args);
  };

  const audioOf = (video) =>
    video
      ? `${video.muted ? "mudo" : "com som"} vol=${video.volume.toFixed(2)} ${video.paused ? "pausado" : "tocando"}`
      : "-";

  const describe = (node) => {
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return {
      tag: node.tagName.toLowerCase(),
      classe: node.className?.toString().slice(0, 80) || null,
      alvo: node.getAttribute?.("data-a-target") ?? null,
      rect: `${Math.round(rect.width)}x${Math.round(rect.height)} @ ${Math.round(rect.left)},${Math.round(rect.top)}`,
    };
  };

  // ---------------------------------------------------------------- deteccao

  const queryAny = (root, selectors) => {
    for (const selector of selectors) {
      const found = root.querySelector(selector);
      if (found) return found;
    }
    return null;
  };

  const matchedAdSignal = (player) =>
    AD_SIGNAL_SELECTORS.find((selector) => player.querySelector(selector)) ?? null;

  const findPlayer = () => queryAny(document, PLAYER_SELECTORS) ?? document.body;

  // O mini-player da stream ao vivo. Procurado no documento inteiro, nao so
  // dentro do player: durante o ad a Twitch renderiza ele na coluna do chat.
  // Alem dos seletores conhecidos ha um heuristico -- se existem dois <video>
  // tocando, o que nao e o do anuncio e a stream --, que sobrevive a Twitch
  // renomear as classes.
  const findStreamBox = (player, adVideo) => {
    const known = queryAny(document, PBYP_SELECTORS);
    if (known) return known;

    for (const video of document.querySelectorAll("video")) {
      if (video === adVideo) continue;
      if (!video.clientWidth || !video.clientHeight) continue;
      // Sobe pro container posicionado pra mover o conjunto, nao o <video> cru.
      return video.closest("div") ?? video;
    }
    return null;
  };

  // O video do AD e o do player principal.
  const findAdVideo = (player) => player.querySelector("video");

  const isAdActive = (player) =>
    Boolean(matchedAdSignal(player)) || Boolean(queryAny(document, PBYP_SELECTORS));

  // ------------------------------------------------------------------- audio

  const keepAdMuted = () => {
    if (state.adVideo && !state.adVideo.muted) state.adVideo.muted = true;
    keepStreamUnmuted();
  };

  const onAdVolumeChange = () => keepAdMuted();

  // Desfaz o mute restaurando o estado anterior. Isso importa porque nos ads
  // server-side o anuncio toca no MESMO <video> da transmissao: terminado o
  // intervalo, a live volta nesse elemento e sem a restauracao ela fica muda
  // ate o usuario recarregar a pagina.
  const unbindMute = ({ restore = true } = {}) => {
    if (muteTimer) {
      clearInterval(muteTimer);
      muteTimer = null;
    }
    if (state.adVideo) {
      state.adVideo.removeEventListener("volumechange", onAdVolumeChange);
      if (restore && state.adVideo.isConnected) {
        state.adVideo.muted = state.adVideoWasMuted;
      }
      state.adVideo = null;
    }
    state.adVideoWasMuted = false;
  };

  const muteAd = (video) => {
    if (!video || state.adVideo === video) return;
    // A Twitch recria o <video> em alguns ads; limpa o anterior antes de trocar.
    if (state.adVideo) {
      state.adVideo.classList.remove("tam-ad-box");
      state.adVideo.removeEventListener("click", onAdBoxClick);
    }
    // O elemento que esta saindo nao e o que vai tocar a live: nao restaura.
    unbindMute({ restore: false });
    state.adVideo = video;
    state.adVideoWasMuted = video.muted;
    video.muted = true;
    video.addEventListener("volumechange", onAdVolumeChange);
    // A Twitch reaplica o volume dela sozinha durante o ad, por isso o reforco
    // periodico em vez de um mute unico.
    muteTimer = setInterval(keepAdMuted, 500);
  };

  // A Twitch remuta o mini-player por conta propria quando ele muda de estado,
  // entao nao basta desmutar uma vez: o estado e reforcado no mesmo tick do
  // mute do anuncio.
  const setStreamAudio = (streamBox, unmuted) => {
    const video = streamBox?.querySelector("video") ?? null;
    state.streamVideo = unmuted ? video : null;
    if (!video) return;
    video.muted = !unmuted;
    if (unmuted) {
      if (!video.volume) video.volume = 1;
      if (video.paused) video.play().catch(() => {});
    }
  };

  const keepStreamUnmuted = () => {
    const video = state.streamVideo;
    if (video?.isConnected && video.muted) video.muted = false;
  };

  // ------------------------------------------------------- posicionamento
  //
  // Posicionar pelo CSS nao funciona aqui: a Twitch poe transform em algum
  // ancestral do mini-player, e isso faz o position:fixed dele se ancorar
  // nesse ancestral em vez da viewport -- um left:240px virava 1820px na tela.
  // Como nao da pra saber de antemao quais elementos tem esse problema, a
  // posicao e aplicada, medida e corrigida pela diferenca.

  const FIXED_PROPS = [
    "position", "left", "top", "right", "bottom",
    "width", "height", "margin", "max-width", "max-height",
  ];

  const clearFixed = (node) => {
    if (!node) return;
    for (const prop of FIXED_PROPS) node.style.removeProperty(prop);
  };

  const placeFixed = (node, box) => {
    if (!node?.isConnected) return;

    const style = node.style;
    style.setProperty("position", "fixed", "important");
    style.setProperty("width", `${box.width}px`, "important");
    style.setProperty("height", `${box.height}px`, "important");
    style.setProperty("max-width", "none", "important");
    style.setProperty("max-height", "none", "important");
    style.setProperty("margin", "0", "important");
    style.setProperty("right", "auto", "important");
    style.setProperty("bottom", "auto", "important");
    style.setProperty("left", `${box.left}px`, "important");
    style.setProperty("top", `${box.top}px`, "important");

    // Mede onde o elemento realmente caiu e desconta a diferenca.
    const got = node.getBoundingClientRect();
    const dx = box.left - got.left;
    const dy = box.top - got.top;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      style.setProperty("left", `${box.left + dx}px`, "important");
      style.setProperty("top", `${box.top + dy}px`, "important");
    }
  };

  const stageBox = () => {
    const stage = state.stage ?? state.player;
    const r = stage?.getBoundingClientRect();
    if (!r?.width || !r?.height) return null;
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  };

  // Onde o quadradinho do anuncio fica, conforme canto e tamanho escolhidos.
  const adBox = (stage) => {
    const margin = 16;
    const controls = 72; // altura da barra de controles do player
    const width = Math.min(
      Math.max(stage.width * (settings.size / 100), 120),
      window.innerWidth * 0.45,
    );
    const height = (width * 9) / 16;
    const corner = settings.corner;

    return {
      width,
      height,
      left: corner.endsWith("l")
        ? stage.left + margin
        : stage.left + stage.width - margin - width,
      top: corner.startsWith("t")
        ? stage.top + margin
        : stage.top + stage.height - controls - height,
    };
  };

  const layoutFixed = () => {
    const stage = stageBox();
    if (!stage) return;

    for (const node of [state.streamBox, state.liveFrame, state.placeholder]) {
      if (node) placeFixed(node, stage);
    }
    if (state.adVideo) placeFixed(state.adVideo, adBox(stage));
  };

  const onViewportChange = () => layoutFixed();

  const trackRect = (on) => {
    if (on === trackingRect) return;
    trackingRect = on;
    const method = on ? "addEventListener" : "removeEventListener";
    window[method]("resize", onViewportChange, { passive: true });
    window[method]("scroll", onViewportChange, { passive: true, capture: true });
  };

  // -------------------------------------------- stream ao vivo durante o ad
  //
  // Nos ads server-side a Twitch nao entrega a transmissao pelo player: o que
  // chega no lugar dela E o anuncio, entao nao ha video escondido pra revelar.
  // A saida e buscar uma segunda copia da stream -- o player de embed oficial,
  // num iframe. O anuncio continua tocando mutado no cantinho, entao a
  // impressao dele acontece normalmente; o embed so ocupa o palco enquanto
  // isso dura.
  //
  // Custos reais disso: dobra a banda durante o intervalo e abre uma segunda
  // sessao de visualizacao. Por isso e uma opcao desligavel no popup.

  // Caminhos de twitch.tv que nao sao nome de canal.
  const RESERVED_PATHS = new Set([
    "directory", "videos", "settings", "u", "friends", "subscriptions",
    "wallet", "drops", "prime", "downloads", "jobs", "turbo", "store",
    "search", "following", "team", "collections", "event", "p", "products",
  ]);

  const getChannel = () => {
    if (location.hostname === "player.twitch.tv") {
      return new URLSearchParams(location.search).get("channel");
    }
    const parts = location.pathname.split("/").filter(Boolean);
    if (!parts.length) return null;
    // /moderator/<canal> e /popout/<canal>/chat
    if (parts[0] === "moderator" || parts[0] === "popout") return parts[1] ?? null;
    if (RESERVED_PATHS.has(parts[0].toLowerCase())) return null;
    return parts[0];
  };

  const liveFrameSrc = (channel) =>
    "https://player.twitch.tv/?" +
    new URLSearchParams({
      channel,
      parent: location.hostname,
      autoplay: "true",
      muted: settings.unmuteStream ? "false" : "true",
    }).toString();

  const removeLiveFrame = () => {
    clearTimeout(liveFrameTimer);
    liveFrameTimer = null;
    state.liveFrame?.remove();
    state.liveFrame = null;
    state.liveFrameState = "off";
  };

  // Retorna true quando o embed esta no ar (ou ainda tentando subir).
  const ensureLiveFrame = (channel) => {
    if (!channel || state.liveFrameState === "blocked") return false;

    const src = liveFrameSrc(channel);
    let frame = state.liveFrame;

    if (frame?.isConnected && frame.dataset.tamSrc === src) return true;

    removeLiveFrame();
    frame = document.createElement("iframe");
    frame.className = "tam-live-frame";
    frame.dataset.tamSrc = src;
    frame.src = src;
    frame.allow = "autoplay; fullscreen; picture-in-picture";
    frame.setAttribute("scrolling", "no");
    frame.addEventListener("load", () => {
      clearTimeout(liveFrameTimer);
      liveFrameTimer = null;
      state.liveFrameState = "live";
      frame.classList.add("tam-live-frame--ready");
      renderDebugPanel();
    });
    document.body.appendChild(frame);

    state.liveFrame = frame;
    state.liveFrameState = "loading";

    // Se a CSP da pagina barrar o iframe ele nunca dispara "load". Nesse caso
    // desiste e cai no aviso, em vez de deixar um retangulo preto no lugar.
    liveFrameTimer = setTimeout(() => {
      if (state.liveFrameState !== "live") {
        log("embed ao vivo bloqueado (sem evento load em 5s)");
        state.liveFrameState = "blocked";
        state.liveFrame?.remove();
        state.liveFrame = null;
        applyLayout();
      }
    }, 5000);

    return true;
  };

  // ------------------------------------------------------- aviso no miolo

  const ensurePlaceholder = (player) => {
    let node = state.placeholder;
    if (!node || !node.isConnected) {
      // Vai no <body> porque e position:fixed -- e porque qualquer no que a
      // gente enfie dentro do player corre o risco de sumir num re-render.
      node = document.createElement("div");
      node.className = PLACEHOLDER_CLASS;
      node.innerHTML =
        '<div class="tam-placeholder__title">Anúncio em andamento</div>' +
        '<div class="tam-placeholder__sub">Mutado e minimizado no canto. ' +
        "A stream volta sozinha quando o anúncio acabar.</div>" +
        '<div class="tam-placeholder__countdown"></div>';
      document.body.appendChild(node);
      state.placeholder = node;
    }

    const countdown = queryAny(player, COUNTDOWN_SELECTORS);
    const slot = node.querySelector(".tam-placeholder__countdown");
    if (slot) slot.textContent = countdown ? countdown.textContent.trim() : "";
    return node;
  };

  const removePlaceholder = () => {
    state.placeholder?.remove();
    state.placeholder = null;
  };

  // --------------------------------------------------- painel de diagnostico

  // Com tam-debug ligado o diagnostico vai pra tela, nao so pro console: um
  // print da pagina passa a bastar pra saber o que aconteceu.
  const renderDebugPanel = () => {
    if (!isDebug()) {
      debugPanel?.remove();
      debugPanel = null;
      return;
    }

    if (!debugPanel || !debugPanel.isConnected) {
      debugPanel = document.createElement("div");
      debugPanel.className = "tam-debug";

      const close = document.createElement("button");
      close.type = "button";
      close.className = "tam-debug__close";
      close.textContent = "×";
      close.title = "Fechar o painel (religa no popup da extensão)";
      close.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        closeDebug();
      });

      const body = document.createElement("pre");
      body.className = "tam-debug__body";

      debugPanel.append(close, body);
      document.body.appendChild(debugPanel);
    }

    const { adVideo, streamBox, stage, mode } = state;
    const box = adVideo?.getBoundingClientRect();
    const css = adVideo ? getComputedStyle(adVideo) : null;

    debugPanel.querySelector(".tam-debug__body").textContent = [
      `modo        ${mode ?? "-"}`,
      `videos      ${document.querySelectorAll("video").length} na pagina`,
      `palco       ${describe(stage)?.rect ?? "-"}`,
      `ad classe   ${adVideo?.classList.contains("tam-ad-box") ? "tam-ad-box OK" : "AUSENTE"}`,
      `ad rect     ${box ? `${Math.round(box.width)}x${Math.round(box.height)} @ ${Math.round(box.left)},${Math.round(box.top)}` : "-"}`,
      `ad css      ${css ? `${css.position} z=${css.zIndex} vis=${css.visibility} op=${css.opacity} disp=${css.display}` : "-"}`,
      `ad pai      ${describe(adVideo?.parentElement)?.classe ?? "-"}`,
      `streamBox   ${describe(streamBox)?.rect ?? "nao encontrado"}`,
      `canal       ${getChannel() ?? "nao identificado"}`,
      `embed live  ${state.liveFrameState}`,
      `audio ad    ${audioOf(adVideo)}`,
      `audio live  ${audioOf(streamBox?.querySelector("video"))} (setting: ${settings.unmuteStream ? "desmutar" : "manter mudo"})`,
      `alvo ad     ${(() => { const s = stageBox(); if (!s) return "-"; const b = adBox(s); return `${Math.round(b.width)}x${Math.round(b.height)} @ ${Math.round(b.left)},${Math.round(b.top)}`; })()}`,
    ].join("\n");
  };

  // ------------------------------------------------------------------ layout

  // Clicar no quadradinho devolve o anuncio ao tamanho normal -- e quem faz
  // isso quer assistir, entao o audio dele volta junto. Clicar de novo manda
  // pro canto e muta outra vez.
  function onAdBoxClick(event) {
    event.preventDefault();
    event.stopPropagation();
    state.userCollapsed = !state.userCollapsed;

    if (state.userCollapsed) {
      const video = state.adVideo;
      unbindMute();
      if (video?.isConnected) video.muted = false;
      state.adVideo = video; // segue sendo o elemento do anuncio, so sem mute
    } else if (state.adVideo) {
      const video = state.adVideo;
      state.adVideo = null; // forca o muteAd a reatar os listeners
      muteAd(video);
    }

    applyLayout();
  }

  const applyLayout = () => {
    const { player, streamBox, adVideo } = state;
    if (!player) return;

    const active = state.adActive && !state.userCollapsed && Boolean(adVideo);

    // O embed e preferido sobre o mini-player da Twitch porque e um player
    // completo: tem audio, controles e escolha de qualidade. O mini-player
    // que a Twitch mostra durante o intervalo e um preview visual e, pelo
    // visto, sem faixa de audio -- nele nao adianta tirar o mudo.
    const liveFrameUp = active && settings.liveDuringAd
      ? ensureLiveFrame(getChannel())
      : (removeLiveFrame(), false);

    const useStreamBox = active && !liveFrameUp && Boolean(streamBox);
    const mode = liveFrameUp ? "embed" : useStreamBox ? "swap" : "aviso";
    state.mode = active ? mode : null;

    const root = document.documentElement;
    root.classList.toggle("tam-on", active);
    root.classList.toggle("tam-mode-swap", active && mode === "swap");
    root.classList.toggle("tam-mode-minimize", active && mode !== "swap");
    root.dataset.tamCorner = settings.corner;

    trackRect(active);

    if (adVideo) {
      adVideo.classList.toggle("tam-ad-box", active);
      if (active) {
        adVideo.addEventListener("click", onAdBoxClick);
        adVideo.title = "Clique para voltar o anúncio ao tamanho normal";
      } else {
        adVideo.removeEventListener("click", onAdBoxClick);
        adVideo.removeAttribute("title");
        clearFixed(adVideo);
      }
    }

    if (streamBox) {
      streamBox.classList.toggle("tam-stream-box", useStreamBox);
      if (!useStreamBox) clearFixed(streamBox);
      setStreamAudio(streamBox, useStreamBox && settings.unmuteStream);
    }

    if (active && mode === "aviso") ensurePlaceholder(player);
    else removePlaceholder();

    if (active) layoutFixed();

    if (active) renderDebugPanel();
    else {
      debugPanel?.remove();
      debugPanel = null;
    }
  };

  const clearLayout = () => {
    const root = document.documentElement;
    root.classList.remove("tam-on", "tam-mode-swap", "tam-mode-minimize");
    delete root.dataset.tamCorner;
    trackRect(false);

    if (state.adVideo) {
      state.adVideo.classList.remove("tam-ad-box");
      state.adVideo.removeEventListener("click", onAdBoxClick);
      state.adVideo.removeAttribute("title");
      clearFixed(state.adVideo);
    }
    if (state.streamBox) {
      state.streamBox.classList.remove("tam-stream-box");
      clearFixed(state.streamBox);
    }
    removePlaceholder();
    removeLiveFrame();
    debugPanel?.remove();
    debugPanel = null;
    state.mode = null;
  };

  // ------------------------------------------------------------------- ciclo

  const evaluate = () => {
    if (!settings.enabled) return;

    const player = findPlayer();

    if (!isAdActive(player)) {
      if (state.adActive) {
        log("ad terminou");
        clearLayout();
        unbindMute();
        state.adActive = false;
        state.streamBox = null;
        state.stage = null;
        state.userCollapsed = false;
      }
      state.player = player;
      return;
    }

    const adVideo = findAdVideo(player);
    const streamBox = findStreamBox(player, adVideo);

    if (!state.adActive) {
      state.userCollapsed = false;
      // O palco e o container do video, medido ANTES de encolhermos o anuncio:
      // o container mantem o tamanho, entao continua sendo a referencia certa
      // mesmo depois que o <video> vira o quadradinho.
      state.stage = adVideo?.parentElement ?? player;
      log("ad detectado", {
        sinal: matchedAdSignal(player),
        modo: streamBox ? "swap" : "minimize",
        videosNaPagina: document.querySelectorAll("video").length,
        player: describe(player),
        palco: describe(state.stage),
        adVideo: describe(adVideo),
        streamBox: describe(streamBox),
      });
    }

    state.player = player;
    state.streamBox = streamBox;
    state.adActive = true;

    if (adVideo) muteAd(adVideo);
    applyLayout();
  };

  let scheduled = false;
  const scheduleEvaluate = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      try {
        evaluate();
      } catch (error) {
        console.debug("[twitch-ad-minimizer]", error);
      }
    });
  };

  const disableEverything = () => {
    clearLayout();
    unbindMute();
    state.adActive = false;
    state.streamBox = null;
    state.stage = null;
    state.userCollapsed = false;
  };

  // --------------------------------------------------------------- settings

  const readSettings = async () => {
    const stored = await api.storage.sync.get(DEFAULTS);
    settings = { ...DEFAULTS, ...stored };
  };

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    for (const [key, change] of Object.entries(changes)) {
      if (key in settings) settings[key] = change.newValue;
    }
    if (!settings.enabled) disableEverything();
    else if (state.adActive) applyLayout();
    else scheduleEvaluate();
  });

  // Sinal de presenca visivel do console da pagina: o content script roda num
  // mundo isolado, entao nao da pra inspecionar nada daqui sem um carimbo no
  // DOM. Checar com document.documentElement.dataset.tamVersion
  const stampPresence = () => {
    const { version } = api.runtime.getManifest();
    document.documentElement.dataset.tamVersion = version;
    return version;
  };

  readSettings().then(() => {
    new MutationObserver(scheduleEvaluate).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    // Rede de seguranca: alguns ads nao disparam mutacao na arvore observada.
    setInterval(scheduleEvaluate, 1000);
    scheduleEvaluate();
    // Em nivel warn de proposito: o filtro padrao do DevTools esconde log/info
    // e essa e a linha que diz se a extensao subiu.
    console.warn(`[twitch-ad-minimizer] ativo v${stampPresence()}`, settings);
  });
})();
