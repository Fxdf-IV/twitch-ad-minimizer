const api = globalThis.browser ?? globalThis.chrome;

const DEFAULTS = {
  enabled: true,
  corner: "tr",
  size: 22,
  unmuteStream: false,
  liveDuringAd: true,
};

const enabledEl = document.getElementById("enabled");
const cornersEl = document.getElementById("corners");
const sizeEl = document.getElementById("size");
const sizeLabelEl = document.getElementById("sizeLabel");
const unmuteEl = document.getElementById("unmuteStream");
const liveEl = document.getElementById("liveDuringAd");

const save = (patch) => api.storage.sync.set(patch);

const render = (settings) => {
  enabledEl.checked = settings.enabled;
  document.body.classList.toggle("off", !settings.enabled);

  for (const button of cornersEl.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.corner === settings.corner));
  }

  sizeEl.value = settings.size;
  sizeLabelEl.textContent = `${settings.size}%`;
  unmuteEl.checked = settings.unmuteStream;
  liveEl.checked = settings.liveDuringAd;
};

api.storage.sync.get(DEFAULTS).then((stored) => render({ ...DEFAULTS, ...stored }));

enabledEl.addEventListener("change", () => {
  document.body.classList.toggle("off", !enabledEl.checked);
  save({ enabled: enabledEl.checked });
});

cornersEl.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-corner]");
  if (!button) return;
  for (const other of cornersEl.querySelectorAll("button")) {
    other.setAttribute("aria-pressed", String(other === button));
  }
  save({ corner: button.dataset.corner });
});

sizeEl.addEventListener("input", () => {
  sizeLabelEl.textContent = `${sizeEl.value}%`;
  save({ size: Number(sizeEl.value) });
});

unmuteEl.addEventListener("change", () => save({ unmuteStream: unmuteEl.checked }));

liveEl.addEventListener("change", () => save({ liveDuringAd: liveEl.checked }));
