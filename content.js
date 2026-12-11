(function () {
  "use strict";

  const core = globalThis.FlashDictCore;
  if (!core) return;

  const HOST_ATTR = "data-flash-dictionary-host";
  const BUTTON_SIZE = 32;
  const GAP = 8;
  const MARGIN = 8;
  const EDITABLE_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

  let enabled = true;
  let hostEl = null;
  let buttonEl = null;
  let currentTerm = null;
  let showTimer = null;

  function isEditable(node) {
    if (!node) return false;
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return Boolean(el && (EDITABLE_TAGS.has(el.tagName) || el.isContentEditable));
  }

  function isInsideHost(target) {
    return Boolean(hostEl && (target === hostEl || hostEl.contains(target)));
  }

  function mountUI() {
    if (hostEl && buttonEl && document.documentElement.contains(hostEl)) return;

    hostEl = document.createElement("div");
    hostEl.setAttribute(HOST_ATTR, "");
    hostEl.style.cssText = "all: initial; position: fixed; inset: 0 auto auto 0; z-index: 2147483647; pointer-events: none;";

    const shadow = hostEl.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      .fd-btn {
        all: unset;
        box-sizing: border-box;
        position: fixed;
        top: 0;
        left: 0;
        width: ${BUTTON_SIZE}px;
        height: ${BUTTON_SIZE}px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        pointer-events: auto;
        user-select: none;
        background: #fff;
        color: #2563eb;
        border: 1px solid rgba(15, 23, 42, 0.14);
        box-shadow: 0 4px 14px rgba(15, 23, 42, 0.18), 0 1px 3px rgba(15, 23, 42, 0.1);
        opacity: 0;
        transform: translateY(4px) scale(0.92);
        transition: opacity 110ms ease-out, transform 110ms ease-out, background-color 120ms, color 120ms;
        visibility: hidden;
      }
      .fd-btn.visible {
        opacity: 1;
        transform: translateY(0) scale(1);
        visibility: visible;
      }
      .fd-btn:hover {
        background: #2563eb;
        color: #fff;
        border-color: #2563eb;
      }
      .fd-btn:active {
        transform: scale(0.94);
      }
      .fd-btn:focus-visible {
        outline: 2px solid #2563eb;
        outline-offset: 2px;
      }
      .fd-btn svg {
        width: 17px;
        height: 17px;
        display: block;
        pointer-events: none;
      }
      @media (prefers-color-scheme: dark) {
        .fd-btn {
          background: #1e293b;
          color: #60a5fa;
          border-color: rgba(148, 163, 184, 0.28);
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45), 0 1px 3px rgba(0, 0, 0, 0.35);
        }
        .fd-btn:hover {
          background: #3b82f6;
          color: #fff;
          border-color: #3b82f6;
        }
      }
    `;

    buttonEl = document.createElement("button");
    buttonEl.type = "button";
    buttonEl.className = "fd-btn";
    buttonEl.setAttribute("aria-label", "Look up in Flash Dictionary");

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");

    for (const d of [
      "M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z",
      "M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"
    ]) {
      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
    }
    buttonEl.appendChild(svg);

    buttonEl.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    buttonEl.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const term = currentTerm;
      hideButton();
      if (term) {
        browser.runtime.sendMessage({ type: "LOOKUP", term }).catch(() => {});
      }
    });

    shadow.append(style, buttonEl);
    document.documentElement.appendChild(hostEl);
  }

  function hideButton() {
    clearTimeout(showTimer);
    showTimer = null;
    currentTerm = null;
    buttonEl?.classList.remove("visible");
  }

  function getSelectionRect(selection) {
    if (!selection || selection.rangeCount === 0) return null;
    const range = selection.getRangeAt(0);
    let rect = range.getBoundingClientRect();
    if ((!rect.width && !rect.height) && range.getClientRects) {
      rect = range.getClientRects()[0] || rect;
    }
    return rect.width || rect.height ? rect : null;
  }

  function showButton(term, rect) {
    mountUI();
    currentTerm = term;

    const maxLeft = Math.max(MARGIN, window.innerWidth - BUTTON_SIZE - MARGIN);
    const left = Math.min(Math.max(MARGIN, rect.left + rect.width / 2 - BUTTON_SIZE / 2), maxLeft);

    let top = rect.top - BUTTON_SIZE - GAP;
    if (top < MARGIN) top = rect.bottom + GAP;
    const maxTop = Math.max(MARGIN, window.innerHeight - BUTTON_SIZE - MARGIN);
    top = Math.min(Math.max(MARGIN, top), maxTop);

    buttonEl.style.left = `${Math.round(left)}px`;
    buttonEl.style.top = `${Math.round(top)}px`;
    buttonEl.title = `Look up "${term}" in Flash Dictionary`;
    buttonEl.classList.add("visible");
  }

  function evaluateSelection() {
    if (!enabled || isEditable(document.activeElement)) return hideButton();

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return hideButton();
    if (isEditable(selection.anchorNode) || isEditable(selection.focusNode)) return hideButton();

    const term = core.sanitizeSelection(selection.toString());
    const rect = term ? getSelectionRect(selection) : null;
    if (!term || !rect) return hideButton();

    showButton(term, rect);
  }

  document.addEventListener("mouseup", (e) => {
    if (!enabled || e.button !== 0 || isInsideHost(e.target)) return;
    clearTimeout(showTimer);
    showTimer = setTimeout(evaluateSelection, 10);
  });

  document.addEventListener("mousedown", (e) => {
    if (!isInsideHost(e.target)) hideButton();
  });

  document.addEventListener("selectionchange", () => {
    if (!buttonEl?.classList.contains("visible")) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !core.sanitizeSelection(selection.toString())) {
      hideButton();
    }
  });

  document.addEventListener("keydown", hideButton);
  window.addEventListener("scroll", hideButton, { capture: true, passive: true });
  window.addEventListener("resize", hideButton, { passive: true });

  browser.storage.local
    .get({ enabled: core.DEFAULT_SETTINGS.enabled })
    .then((data) => {
      enabled = Boolean(data.enabled);
      if (!enabled) hideButton();
    })
    .catch(() => {});

  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.enabled) {
      enabled = Boolean(changes.enabled.newValue);
      if (!enabled) hideButton();
    }
  });
})();
