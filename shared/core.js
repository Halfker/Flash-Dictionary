(function (root) {
  "use strict";

  const PRESETS = [
    { id: "cambridge", name: "Cambridge", template: "https://dictionary.cambridge.org/search/english/direct/?q=%s" },
    { id: "oxford", name: "Oxford Learner's", template: "https://www.oxfordlearnersdictionaries.com/search/english/?q=%s" },
    { id: "merriam", name: "Merriam-Webster", template: "https://www.merriam-webster.com/dictionary/%s" },
    { id: "wiktionary", name: "Wiktionary", template: "https://en.wiktionary.org/wiki/Special:Search?search=%s" },
    { id: "urban", name: "Urban Dictionary", template: "https://www.urbandictionary.com/define.php?term=%s" }
  ];

  const PRESET_MAP = Object.fromEntries(PRESETS.map((p) => [p.id, p]));

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    presetId: "cambridge",
    customUrl: "",
    openIn: "window",
    reuseTab: true
  });

  const MAX_HISTORY = 20;
  const MAX_SELECTION_LENGTH = 60;
  const MAX_WORD_COUNT = 3;

  const EDGE_PUNCTUATION = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

  function collapseWhitespace(text) {
    return typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
  }

  function sanitizeSelection(rawText) {
    const collapsed = collapseWhitespace(rawText);
    if (!collapsed) return null;

    if (/^https?:\/\//i.test(collapsed) || /^www\./i.test(collapsed) || /\S+@\S+/.test(collapsed)) {
      return null;
    }

    const cleaned = collapsed.replace(EDGE_PUNCTUATION, "").trim();
    if (!cleaned || cleaned.length > MAX_SELECTION_LENGTH || !/\p{L}/u.test(cleaned)) {
      return null;
    }

    if (cleaned.split(" ").length > MAX_WORD_COUNT) {
      return null;
    }

    return cleaned;
  }

  function sanitizeContextMenuSelection(rawText) {
    const collapsed = collapseWhitespace(rawText);
    if (!collapsed) return null;
    return collapsed.replace(EDGE_PUNCTUATION, "").trim() || collapsed;
  }

  function validateCustomUrl(template) {
    const normalized = typeof template === "string" ? template.trim() : "";
    if (!normalized) {
      return { valid: false, error: "Enter a URL template with %s." };
    }
    if (!normalized.includes("%s")) {
      return { valid: false, error: "URL must include the %s placeholder." };
    }

    let parsed;
    try {
      parsed = new URL(normalized.replace(/%s/g, "example"));
    } catch {
      return { valid: false, error: "Enter a valid http:// or https:// URL." };
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { valid: false, error: "URL must start with http:// or https://." };
    }

    return { valid: true, normalized };
  }

  function resolveTemplate(settings) {
    const merged = { ...DEFAULT_SETTINGS, ...settings };

    if (merged.presetId === "custom") {
      const check = validateCustomUrl(merged.customUrl);
      if (check.valid) return check.normalized;
    }

    return PRESET_MAP[merged.presetId]?.template || PRESET_MAP.cambridge.template;
  }

  function buildLookupUrl(term, settings) {
    const encoded = encodeURIComponent(term);
    // Use a replacer function so "$" in encoded terms isn't treated as a replacement pattern.
    return resolveTemplate(settings).replace(/%s/g, () => encoded);
  }

  function extractHost(url) {
    if (typeof url !== "string" || !url) return null;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      return parsed.hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      return null;
    }
  }

  function hostsMatch(hostA, hostB) {
    if (!hostA || !hostB) return false;
    const a = hostA.toLowerCase().replace(/^www\./, "");
    const b = hostB.toLowerCase().replace(/^www\./, "");
    if (a === b || a.endsWith("." + b) || b.endsWith("." + a)) return true;

    const partsA = a.split(".");
    const partsB = b.split(".");
    return partsA.length >= 2 && partsB.length >= 2 &&
      partsA.slice(-2).join(".") === partsB.slice(-2).join(".");
  }

  function shouldReuseTab({ reuseEnabled, trackedEntry, existingTab, targetWindowId }) {
    if (!reuseEnabled || !trackedEntry || !existingTab) return false;
    if (typeof targetWindowId === "number" && existingTab.windowId !== targetWindowId) return false;
    if (typeof trackedEntry.windowId === "number" && existingTab.windowId !== trackedEntry.windowId) return false;

    return hostsMatch(extractHost(existingTab.url), trackedEntry.lastHost);
  }

  function addToHistory(history, term, maxItems = MAX_HISTORY) {
    const list = Array.isArray(history) ? history : [];
    const clean = typeof term === "string" ? term.trim() : "";
    if (!clean) return list.slice(0, maxItems);

    const lower = clean.toLowerCase();
    const deduped = list.filter((item) => typeof item === "string" && item.toLowerCase() !== lower);
    return [clean, ...deduped].slice(0, maxItems);
  }

  const FlashDictCore = {
    PRESETS,
    PRESET_MAP,
    DEFAULT_SETTINGS,
    MAX_HISTORY,
    sanitizeSelection,
    sanitizeContextMenuSelection,
    validateCustomUrl,
    resolveTemplate,
    buildLookupUrl,
    extractHost,
    hostsMatch,
    shouldReuseTab,
    addToHistory
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = FlashDictCore;
  } else {
    root.FlashDictCore = FlashDictCore;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
