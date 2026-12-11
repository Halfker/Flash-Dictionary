(function () {
  "use strict";

  const core = globalThis.FlashDictCore;
  const $ = (id) => document.getElementById(id);

  const enabledToggle = $("enabledToggle");
  const statusText = $("statusText");
  const presetSelect = $("presetSelect");
  const customUrlGroup = $("customUrlGroup");
  const customUrlInput = $("customUrlInput");
  const saveCustomUrlBtn = $("saveCustomUrlBtn");
  const customUrlFeedback = $("customUrlFeedback");
  const openInWindowBtn = $("openInWindowBtn");
  const openInTabBtn = $("openInTabBtn");
  const reuseLabel = $("reuseLabel");
  const reuseHint = $("reuseHint");
  const reuseTabToggle = $("reuseTabToggle");
  const historyCount = $("historyCount");
  const clearHistoryBtn = $("clearHistoryBtn");
  const historyList = $("historyList");
  const historyEmpty = $("historyEmpty");

  function populatePresets() {
    const options = [
      ...core.PRESETS.map((p) => ({ value: p.id, text: p.name })),
      { value: "custom", text: "Custom URL…" }
    ];
    presetSelect.replaceChildren(
      ...options.map(({ value, text }) => {
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = text;
        return opt;
      })
    );
  }

  function renderEnabled(enabled) {
    enabledToggle.checked = enabled;
    statusText.textContent = enabled
      ? "Floating button active"
      : "Paused · right-click menu still works";
  }

  function setCustomFeedback(message = "", type = "") {
    customUrlFeedback.textContent = message;
    customUrlFeedback.className = type ? `feedback ${type}` : "feedback";
  }

  function toggleCustomUrl(isCustom) {
    customUrlGroup.classList.toggle("hidden", !isCustom);
    if (!isCustom) setCustomFeedback();
  }

  function renderOpenIn(mode) {
    const isWindow = mode !== "tab";
    openInWindowBtn.classList.toggle("active", isWindow);
    openInWindowBtn.setAttribute("aria-checked", String(isWindow));
    openInTabBtn.classList.toggle("active", !isWindow);
    openInTabBtn.setAttribute("aria-checked", String(!isWindow));

    reuseLabel.textContent = isWindow ? "Reuse dictionary window" : "Reuse dictionary tab";
    reuseHint.textContent = isWindow
      ? "Updates the open dictionary window"
      : "Updates the open dictionary tab in this window";
  }

  function renderHistory(history) {
    const items = Array.isArray(history) ? history : [];
    historyCount.textContent = String(items.length);
    clearHistoryBtn.disabled = items.length === 0;
    historyList.classList.toggle("hidden", items.length === 0);
    historyEmpty.classList.toggle("hidden", items.length > 0);

    historyList.replaceChildren(
      ...items.map((term) => {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "history-item-btn";
        btn.title = `Look up "${term}"`;

        const label = document.createElement("span");
        label.className = "history-term";
        label.textContent = term;

        const arrow = document.createElement("span");
        arrow.className = "history-arrow";
        arrow.textContent = "↗";
        arrow.setAttribute("aria-hidden", "true");

        btn.append(label, arrow);
        btn.addEventListener("click", async () => {
          await browser.runtime.sendMessage({ type: "LOOKUP_FROM_POPUP", term });
          window.close();
        });

        li.appendChild(btn);
        return li;
      })
    );
  }

  async function saveCustomUrl() {
    const check = core.validateCustomUrl(customUrlInput.value);
    if (!check.valid) {
      setCustomFeedback(check.error, "error");
      return;
    }

    customUrlInput.value = check.normalized;
    await browser.storage.local.set({ presetId: "custom", customUrl: check.normalized });
    setCustomFeedback("Custom URL saved.", "success");
  }

  async function setOpenIn(mode) {
    const openIn = mode === "tab" ? "tab" : "window";
    renderOpenIn(openIn);
    await browser.storage.local.set({ openIn });
  }

  async function init() {
    populatePresets();

    const data = await browser.storage.local.get({ ...core.DEFAULT_SETTINGS, history: [] });
    renderEnabled(Boolean(data.enabled));

    const presetId = data.presetId === "custom" || core.PRESET_MAP[data.presetId]
      ? data.presetId
      : core.DEFAULT_SETTINGS.presetId;
    presetSelect.value = presetId;
    customUrlInput.value = typeof data.customUrl === "string" ? data.customUrl : "";
    toggleCustomUrl(presetId === "custom");

    renderOpenIn(data.openIn);
    reuseTabToggle.checked = Boolean(data.reuseTab);
    renderHistory(data.history);
  }

  enabledToggle.addEventListener("change", () => {
    const enabled = enabledToggle.checked;
    renderEnabled(enabled);
    browser.storage.local.set({ enabled });
  });

  presetSelect.addEventListener("change", () => {
    const presetId = presetSelect.value;
    const isCustom = presetId === "custom";
    toggleCustomUrl(isCustom);

    if (!isCustom) {
      browser.storage.local.set({ presetId });
      return;
    }

    customUrlInput.focus();
    const check = core.validateCustomUrl(customUrlInput.value);
    if (check.valid) {
      browser.storage.local.set({ presetId: "custom", customUrl: check.normalized });
    } else {
      browser.storage.local.set({ presetId: "custom" });
      setCustomFeedback("Enter a URL containing %s and click Save.");
    }
  });

  saveCustomUrlBtn.addEventListener("click", saveCustomUrl);
  customUrlInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      saveCustomUrl();
    }
  });

  customUrlInput.addEventListener("input", () => {
    if (!customUrlInput.value.trim()) return setCustomFeedback();
    const check = core.validateCustomUrl(customUrlInput.value);
    setCustomFeedback(
      check.valid ? "Looks good — press Save or Enter." : check.error,
      check.valid ? "" : "error"
    );
  });

  openInWindowBtn.addEventListener("click", () => setOpenIn("window"));
  openInTabBtn.addEventListener("click", () => setOpenIn("tab"));

  reuseTabToggle.addEventListener("change", () => {
    browser.storage.local.set({ reuseTab: reuseTabToggle.checked });
  });

  clearHistoryBtn.addEventListener("click", async () => {
    await browser.storage.local.set({ history: [] });
    renderHistory([]);
  });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.history) renderHistory(changes.history.newValue);
    if (changes.enabled) renderEnabled(Boolean(changes.enabled.newValue));
  });

  init();
})();
