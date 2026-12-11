"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const core = require("../shared/core.js");

describe("sanitizeSelection", () => {
  it("accepts 1 to 3 words and trims outer whitespace/punctuation", () => {
    assert.equal(core.sanitizeSelection("  serendipity  "), "serendipity");
    assert.equal(core.sanitizeSelection("“ephemeral,”"), "ephemeral");
    assert.equal(core.sanitizeSelection("break a leg!"), "break a leg");
    assert.equal(core.sanitizeSelection("well-known"), "well-known");
    assert.equal(core.sanitizeSelection("don't"), "don't");
    assert.equal(core.sanitizeSelection("  café   au   lait. "), "café au lait");
    assert.equal(core.sanitizeSelection("日本語"), "日本語");
  });

  it("rejects empty, punctuation-only, or 4+ word selections", () => {
    assert.equal(core.sanitizeSelection(""), null);
    assert.equal(core.sanitizeSelection("   \n\t "), null);
    assert.equal(core.sanitizeSelection("...!!!"), null);
    assert.equal(core.sanitizeSelection("one two three four"), null);
    assert.equal(core.sanitizeSelection(null), null);
  });

  it("rejects pure numbers, URLs, emails, and overly long strings", () => {
    assert.equal(core.sanitizeSelection("2026"), null);
    assert.equal(core.sanitizeSelection("123-456"), null);
    assert.equal(core.sanitizeSelection("https://example.com"), null);
    assert.equal(core.sanitizeSelection("www.example.com"), null);
    assert.equal(core.sanitizeSelection("user@example.com"), null);
    assert.equal(core.sanitizeSelection("a".repeat(61)), null);
  });
});

describe("sanitizeContextMenuSelection", () => {
  it("trims whitespace and outer punctuation without word-count cap", () => {
    assert.equal(
      core.sanitizeContextMenuSelection("  “once in a blue moon.” "),
      "once in a blue moon"
    );
    assert.equal(core.sanitizeContextMenuSelection("   "), null);
  });
});

describe("validateCustomUrl & buildLookupUrl", () => {
  it("builds URLs for all 5 built-in presets", () => {
    assert.equal(
      core.buildLookupUrl("take off", { presetId: "cambridge" }),
      "https://dictionary.cambridge.org/search/english/direct/?q=take%20off"
    );
    assert.equal(
      core.buildLookupUrl("ubiquitous", { presetId: "oxford" }),
      "https://www.oxfordlearnersdictionaries.com/search/english/?q=ubiquitous"
    );
    assert.equal(
      core.buildLookupUrl("facetious", { presetId: "merriam" }),
      "https://www.merriam-webster.com/dictionary/facetious"
    );
    assert.equal(
      core.buildLookupUrl("naïve", { presetId: "wiktionary" }),
      "https://en.wiktionary.org/wiki/Special:Search?search=na%C3%AFve"
    );
    assert.equal(
      core.buildLookupUrl("low key", { presetId: "urban" }),
      "https://www.urbandictionary.com/define.php?term=low%20key"
    );
  });

  it("validates custom URL templates safely", () => {
    assert.equal(core.validateCustomUrl("https://example.com/search?q=%s").valid, true);
    assert.equal(core.validateCustomUrl("http://localhost:8000/define/%s").valid, true);
    assert.equal(core.validateCustomUrl("https://example.com/search").valid, false);
    assert.equal(core.validateCustomUrl("javascript:alert(%s)").valid, false);
    assert.equal(core.validateCustomUrl("not a url %s").valid, false);
    assert.equal(core.validateCustomUrl("").valid, false);
  });

  it("uses custom URL when valid and handles special characters like $ safely", () => {
    const url = core.buildLookupUrl("c&a $1", {
      presetId: "custom",
      customUrl: "https://dict.example.org/q=%s"
    });
    assert.equal(url, "https://dict.example.org/q=c%26a%20%241");
  });

  it("falls back to Cambridge if custom URL is invalid", () => {
    const url = core.buildLookupUrl("hello", {
      presetId: "custom",
      customUrl: "invalid-template"
    });
    assert.equal(
      url,
      "https://dictionary.cambridge.org/search/english/direct/?q=hello"
    );
  });
});

describe("extractHost, hostsMatch, and shouldReuseTab", () => {
  it("matches identical hosts and related subdomains", () => {
    assert.equal(core.extractHost("https://www.merriam-webster.com/dictionary/test"), "merriam-webster.com");
    assert.equal(core.hostsMatch("dictionary.cambridge.org", "cambridge.org"), true);
    assert.equal(core.hostsMatch("en.wiktionary.org", "m.wiktionary.org"), true);
    assert.equal(core.hostsMatch("cambridge.org", "youtube.com"), false);
  });

  it("reuses tracked tab in same window on same dictionary domain", () => {
    const ok = core.shouldReuseTab({
      reuseEnabled: true,
      trackedEntry: { tabId: 42, windowId: 1, lastHost: "dictionary.cambridge.org" },
      existingTab: { id: 42, windowId: 1, url: "https://dictionary.cambridge.org/dictionary/english/hello" },
      targetWindowId: 1
    });
    assert.equal(ok, true);
  });

  it("reuses tracked tab in dedicated window mode when domain matches", () => {
    assert.equal(core.DEFAULT_SETTINGS.openIn, "window");
    const ok = core.shouldReuseTab({
      reuseEnabled: true,
      trackedEntry: { tabId: 99, windowId: 7, lastHost: "dictionary.cambridge.org" },
      existingTab: { id: 99, windowId: 7, url: "https://dictionary.cambridge.org/dictionary/english/hello" }
    });
    assert.equal(ok, true);
  });

  it("does not reuse tab if user navigated away to another domain", () => {
    const ok = core.shouldReuseTab({
      reuseEnabled: true,
      trackedEntry: { tabId: 42, windowId: 1, lastHost: "dictionary.cambridge.org" },
      existingTab: { id: 42, windowId: 1, url: "https://www.youtube.com/watch?v=123" },
      targetWindowId: 1
    });
    assert.equal(ok, false);
  });

  it("does not reuse tab across different windows or when reuse is disabled", () => {
    assert.equal(
      core.shouldReuseTab({
        reuseEnabled: true,
        trackedEntry: { tabId: 42, windowId: 1, lastHost: "dictionary.cambridge.org" },
        existingTab: { id: 42, windowId: 1, url: "https://dictionary.cambridge.org/dictionary/english/hello" },
        targetWindowId: 2
      }),
      false
    );
    assert.equal(
      core.shouldReuseTab({
        reuseEnabled: false,
        trackedEntry: { tabId: 42, windowId: 1, lastHost: "dictionary.cambridge.org" },
        existingTab: { id: 42, windowId: 1, url: "https://dictionary.cambridge.org/dictionary/english/hello" },
        targetWindowId: 1
      }),
      false
    );
  });
});

describe("addToHistory", () => {
  it("deduplicates case-insensitively, moves to top, and caps at maxItems", () => {
    let history = [];
    history = core.addToHistory(history, "Alpha", 3);
    history = core.addToHistory(history, "Beta", 3);
    history = core.addToHistory(history, "Gamma", 3);
    history = core.addToHistory(history, "alpha", 3);
    assert.deepEqual(history, ["alpha", "Gamma", "Beta"]);

    history = core.addToHistory(history, "Delta", 3);
    assert.deepEqual(history, ["Delta", "alpha", "Gamma"]);
  });
});
