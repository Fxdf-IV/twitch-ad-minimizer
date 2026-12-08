// Twitch Ad Minimizer - content script
//
// Objetivo: assim que um AD comeca, mutar o anuncio e inverter o layout do
// player: a stream ao vivo (o mini-player "picture-by-picture" que a Twitch
// mostra no canto durante o ad) vai pra area principal, e o AD vira o
// quadradinho no canto superior, em cima do chat.

(() => {
  "use strict";

  const api = globalThis.browser ?? globalThis.chrome;

  const DEFAULTS = {
    enabled: true,
    corner: "tr", // tr | tl | br | bl
    size: 22, // largura do mini-player do AD, em % da largura do player
    unmuteStream: false, // tirar o mudo da stream ao vivo durante o AD
  };

  let settings = { ...DEFAULTS };

  // A Twitch troca esses seletores de vez em quando. Quando a deteccao parar
  // de funcionar, e aqui que se mexe: basta adicionar o seletor novo na lista.
  const AD_SIGNAL_SELECTORS = [
    '[data-a-target="video-ad-label"]',
    '[data-a-target="video-ad-countdown"]',
    '[data-a-target="ad-countdown-text"]',
    '[data-a-target="player-ad-overlay"]',
    '[data-test-selector="sad-overlay"]',
    ".player-ad-notice",
    ".video-player__ad-container",
  ];

  const PBYP_SELECTORS = [
    '[data-a-target="pbyp-player-instance"]',
    '[data-test-selector="picture-by-picture-player"]',
    ".picture-by-picture-player",
  ];

  const PLAYER_SELECTORS = [
    '[data-a-target="video-player"]',
    ".video-player",
    ".persistent-player",
  ];

  const CORNER_OFFSET = "1rem";

  let state = {
    adActive: false,
    player: null,
    adVideo: null,
    streamBox: null,
    userCollapsed: false, // true quando o usuario clica no box do AD pra desfazer
  };

  let muteTimer = null;

  // ---------------------------------------------------------------- deteccao

  const queryAny = (root, selectors) => {
    for (const selector of selectors) {
      const found = root.querySelector(selector);
      if (found) return found;
    }
    return null;
  };

  const findPlayer = () => queryAny(document, PLAYER_SELECTORS) ?? document.body;

  const findStreamBox = (player) => queryAny(player, PBYP_SELECTORS);

  // O video do AD e o video do player principal, ou seja, qualquer <video> que
  // nao esteja dentro do mini-player da stream.
  const findAdVideo = (player, streamBox) => {
    for (const video of player.querySelectorAll("video")) {
      if (!streamBox || !streamBox.contains(video)) return video;
    }
    return null;
  };

  const isAdActive = (player) =>
    Boolean(queryAny(player, AD_SIGNAL_SELECTORS)) || Boolean(findStreamBox(player));

  // ------------------------------------------------------------------- audio

  const keepAdMuted = () => {
    if (!state.adVideo) return;
    if (!state.adVideo.muted) state.adVideo.muted = true;
  };

  const onAdVolumeChange = () => keepAdMuted();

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
    // A Twitch reaplica o volume dela por conta propria algumas vezes durante o
    // ad, por isso o reforco periodico em vez de um mute unico.
    muteTimer = setInterval(keepAdMuted, 500);
  };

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

  const setStreamAudio = (streamBox, unmuted) => {
    const video = streamBox?.querySelector("video");
    if (!video) return;
    video.muted = !unmuted;
    if (unmuted && video.paused) video.play().catch(() => {});
  };

  // ------------------------------------------------------------------ layout

  const onAdBoxClick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    state.userCollapsed = !state.userCollapsed;
    applyLayout();
  };

  const applyLayout = () => {
    const { player, streamBox } = state;
    if (!player) return;

    const swapping = state.adActive && Boolean(streamBox) && !state.userCollapsed;

    player.classList.toggle("tam-active", swapping);
    player.dataset.tamCorner = settings.corner;
    player.style.setProperty("--tam-size", `${settings.size}%`);
    player.style.setProperty("--tam-offset", CORNER_OFFSET);

    const adBox = state.adVideo;
    if (adBox) {
      adBox.classList.toggle("tam-ad-box", swapping);
      if (swapping) {
        adBox.addEventListener("click", onAdBoxClick);
        adBox.title = "Clique para voltar o AD pro tamanho normal";
      } else {
        adBox.removeEventListener("click", onAdBoxClick);
        adBox.removeAttribute("title");
      }
    }

    if (streamBox) {
      streamBox.classList.toggle("tam-stream-box", swapping);
      setStreamAudio(streamBox, swapping && settings.unmuteStream);
    }
  };

  const clearLayout = () => {
    if (state.player) {
      state.player.classList.remove("tam-active");
      delete state.player.dataset.tamCorner;
      state.player.style.removeProperty("--tam-size");
      state.player.style.removeProperty("--tam-offset");
    }
    if (state.adVideo) {
      state.adVideo.classList.remove("tam-ad-box");
      state.adVideo.removeEventListener("click", onAdBoxClick);
      state.adVideo.removeAttribute("title");
    }
    if (state.streamBox) state.streamBox.classList.remove("tam-stream-box");
  };

  // ------------------------------------------------------------------- ciclo

  const evaluate = () => {
    if (!settings.enabled) return;

    const player = findPlayer();
    const adActive = isAdActive(player);

    if (!adActive) {
      if (state.adActive) {
        clearLayout();
        unbindMute();
        state = { ...state, adActive: false, streamBox: null, userCollapsed: false };
      }
      state.player = player;
      return;
    }

    const streamBox = findStreamBox(player);
    const adVideo = findAdVideo(player, streamBox);

    const started = !state.adActive;
    if (started) state.userCollapsed = false;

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
    state = { ...state, adActive: false, streamBox: null, userCollapsed: false };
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
    else scheduleEvaluate();
    if (settings.enabled && state.adActive) applyLayout();
  });

  readSettings().then(() => {
    new MutationObserver(scheduleEvaluate).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    // Rede de seguranca: alguns ads nao disparam mutacao visivel na arvore que
    // observamos (troca so de atributo interno do player).
    setInterval(scheduleEvaluate, 1000);
    scheduleEvaluate();
  });
})();
