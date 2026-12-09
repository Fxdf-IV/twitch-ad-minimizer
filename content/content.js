// Twitch Ad Minimizer - content script
//
// Assim que um AD comeca: muta o anuncio e manda ele pro cantinho do player.
//
// Dois modos, escolhidos automaticamente conforme o tipo de ad:
//
//   swap     A Twitch manteve a stream rodando num mini-player
//            ("picture-by-picture"). A stream assume a area principal e o AD
//            vira o quadradinho no canto.
//   minimize A Twitch interrompeu a stream (ad server-side). Nao ha video ao
//            vivo pra promover, entao o AD vai pro canto do mesmo jeito e a
//            area principal recebe um aviso de que a stream ja volta.
//
// Debug: localStorage.setItem("tam-debug", "1") e recarregue. O console passa
// a mostrar o que foi detectado a cada ad.

(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;

  const DEFAULTS = {
    enabled: true,
    corner: "tr", // tr | tl | br | bl
    size: 22, // largura do mini-player do AD, em % da largura do player
    unmuteStream: false, // tirar o mudo da stream ao vivo durante o AD (so no modo swap)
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

  const CORNER_OFFSET = "1rem";
  const PLACEHOLDER_CLASS = "tam-placeholder";

  let state = {
    adActive: false,
    mode: null, // "swap" | "minimize"
    player: null,
    adVideo: null,
    streamBox: null,
    placeholder: null,
    userCollapsed: false, // true quando o usuario clica no AD pra desfazer
  };

  let muteTimer = null;

  // ------------------------------------------------------------------ debug

  const isDebug = () => {
    try {
      return localStorage.getItem("tam-debug") === "1";
    } catch {
      return false;
    }
  };

  // console.warn, nao log: o filtro padrao do DevTools esconde log/info e a
  // mensagem some justamente de quem esta tentando diagnosticar.
  const log = (...args) => {
    if (isDebug()) console.warn("[twitch-ad-minimizer]", ...args);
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

  // O mini-player da stream ao vivo. Alem dos seletores conhecidos, cai num
  // heuristico: se o player tem dois <video>, o menor deles e o picture-by-
  // picture -- isso sobrevive a Twitch renomear as classes.
  const findStreamBox = (player) => {
    const known = queryAny(player, PBYP_SELECTORS);
    if (known) return known;

    const videos = [...player.querySelectorAll("video")];
    if (videos.length < 2) return null;

    const sorted = videos.sort((a, b) => b.clientWidth - a.clientWidth);
    const smallest = sorted.at(-1);
    if (!smallest.clientWidth) return null;
    // O container posicionado do mini-player, pra mover o conjunto e nao so o
    // <video> cru.
    return smallest.parentElement ?? smallest;
  };

  // O video do AD e o do player principal: qualquer <video> fora do mini-player.
  const findAdVideo = (player, streamBox) => {
    for (const video of player.querySelectorAll("video")) {
      if (!streamBox || !streamBox.contains(video)) return video;
    }
    return null;
  };

  const isAdActive = (player) =>
    Boolean(matchedAdSignal(player)) || Boolean(queryAny(player, PBYP_SELECTORS));

  // ------------------------------------------------------------------- audio

  const keepAdMuted = () => {
    if (state.adVideo && !state.adVideo.muted) state.adVideo.muted = true;
  };

  const onAdVolumeChange = () => keepAdMuted();

  const unbindMute = () => {
    if (muteTimer) {
      clearInterval(muteTimer);
      muteTimer = null;
    }
    if (state.adVideo) {
      state.adVideo.removeEventListener("volumechange", onAdVolumeChange);
      state.adVideo = null;
    }
  };

  const muteAd = (video) => {
    if (!video || state.adVideo === video) return;
    // A Twitch recria o <video> em alguns ads; limpa o anterior antes de trocar.
    if (state.adVideo) {
      state.adVideo.classList.remove("tam-ad-box");
      state.adVideo.removeEventListener("click", onAdBoxClick);
    }
    unbindMute();
    state.adVideo = video;
    video.muted = true;
    video.addEventListener("volumechange", onAdVolumeChange);
    // A Twitch reaplica o volume dela sozinha durante o ad, por isso o reforco
    // periodico em vez de um mute unico.
    muteTimer = setInterval(keepAdMuted, 500);
  };

  const setStreamAudio = (streamBox, unmuted) => {
    const video = streamBox?.querySelector("video");
    if (!video) return;
    video.muted = !unmuted;
    if (unmuted && video.paused) video.play().catch(() => {});
  };

  // ------------------------------------------------------- aviso no miolo

  const ensurePlaceholder = (player) => {
    let node = state.placeholder;
    if (!node || !node.isConnected) {
      // Recriado quando o React da Twitch varre a arvore do player.
      node = document.createElement("div");
      node.className = PLACEHOLDER_CLASS;
      node.innerHTML =
        '<div class="tam-placeholder__title">Anúncio em andamento</div>' +
        '<div class="tam-placeholder__sub">Mutado e minimizado no canto. ' +
        "A stream volta sozinha quando o anúncio acabar.</div>" +
        '<div class="tam-placeholder__countdown"></div>';
      player.appendChild(node);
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

  // ------------------------------------------------------------------ layout

  function onAdBoxClick(event) {
    event.preventDefault();
    event.stopPropagation();
    state.userCollapsed = !state.userCollapsed;
    applyLayout();
  }

  const applyLayout = () => {
    const { player, streamBox, adVideo } = state;
    if (!player) return;

    const active = state.adActive && !state.userCollapsed && Boolean(adVideo);
    const mode = streamBox ? "swap" : "minimize";
    state.mode = active ? mode : null;

    player.classList.toggle("tam-active", active);
    player.classList.toggle("tam-mode-swap", active && mode === "swap");
    player.classList.toggle("tam-mode-minimize", active && mode === "minimize");
    player.dataset.tamCorner = settings.corner;
    player.style.setProperty("--tam-size", `${settings.size}%`);
    player.style.setProperty("--tam-offset", CORNER_OFFSET);

    if (adVideo) {
      adVideo.classList.toggle("tam-ad-box", active);
      if (active) {
        adVideo.addEventListener("click", onAdBoxClick);
        adVideo.title = "Clique para voltar o anúncio ao tamanho normal";
      } else {
        adVideo.removeEventListener("click", onAdBoxClick);
        adVideo.removeAttribute("title");
      }
    }

    if (streamBox) {
      streamBox.classList.toggle("tam-stream-box", active);
      setStreamAudio(streamBox, active && settings.unmuteStream);
    }

    if (active && mode === "minimize") ensurePlaceholder(player);
    else removePlaceholder();
  };

  const clearLayout = () => {
    if (state.player) {
      state.player.classList.remove("tam-active", "tam-mode-swap", "tam-mode-minimize");
      delete state.player.dataset.tamCorner;
      state.player.style.removeProperty("--tam-size");
      state.player.style.removeProperty("--tam-offset");
    }
    if (state.adVideo) {
      state.adVideo.classList.remove("tam-ad-box");
      state.adVideo.removeEventListener("click", onAdBoxClick);
      state.adVideo.removeAttribute("title");
    }
    state.streamBox?.classList.remove("tam-stream-box");
    removePlaceholder();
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
        state.userCollapsed = false;
      }
      state.player = player;
      return;
    }

    const streamBox = findStreamBox(player);
    const adVideo = findAdVideo(player, streamBox);

    if (!state.adActive) {
      state.userCollapsed = false;
      log("ad detectado", {
        sinal: matchedAdSignal(player),
        videos: player.querySelectorAll("video").length,
        streamBox: streamBox ? streamBox.className || streamBox.tagName : null,
        modo: streamBox ? "swap" : "minimize",
        adVideo: Boolean(adVideo),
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
    const version = api.runtime.getManifest().version;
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
    // Em nivel warn de proposito: o filtro padrao do DevTools costuma esconder
    // log/info, e essa e a linha que diz se a extensao subiu.
    console.warn(`[twitch-ad-minimizer] ativo v${stampPresence()}`, settings);
  });
})();
