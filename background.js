(function () {
  "use strict";

  const core = globalThis.FlashDictCore;
  const CONTEXT_MENU_ID = "flash-dictionary-lookup";
  const TRACKED_KEY = "trackedTabs";
  const WINDOW_MODE_KEY = "dedicatedWindow";

  let fallbackTracked = {};

  async function getTrackedTabs() {
    try {
      const data = await browser.storage.session.get({ [TRACKED_KEY]: {} });
      return data[TRACKED_KEY] || {};
    } catch {
      return { ...fallbackTracked };
    }
  }

  async function setTrackedTabs(map) {
    fallbackTracked = { ...map };
    try {
      await browser.storage.session.set({ [TRACKED_KEY]: map });
    } catch {}
  }

  async function updateBadge(enabled) {
    try {
      if (enabled) {
        await browser.action.setBadgeText({ text: "" });
      } else {
        await browser.action.setBadgeBackgroundColor({ color: "#64748B" });
        await browser.action.setBadgeText({ text: "OFF" });
      }
    } catch {}
  }

  async function initBackground() {
    try {
      await browser.contextMenus.removeAll();
    } catch {}

    browser.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: "Look up '%s' in Flash Dictionary",
      contexts: ["selection"]
    });

    const { settings } = await loadState();
    await updateBadge(settings.enabled);
  }

  async function loadState() {
    const data = await browser.storage.local.get({ ...core.DEFAULT_SETTINGS, history: [] });
    return {
      settings: {
        enabled: Boolean(data.enabled),
        presetId: data.presetId,
        customUrl: data.customUrl,
        openIn: data.openIn === "tab" ? "tab" : "window",
        reuseTab: Boolean(data.reuseTab)
      },
      history: Array.isArray(data.history) ? data.history : []
    };
  }

  async function tryReuse(trackedTabs, key, targetUrl, targetHost, { focusWindow, targetWindowId } = {}) {
    const entry = trackedTabs[key];
    if (!entry) return false;

    try {
      const tab = await browser.tabs.get(entry.tabId);
      if (!core.shouldReuseTab({ reuseEnabled: true, trackedEntry: entry, existingTab: tab, targetWindowId })) {
        return false;
      }

      await browser.tabs.update(tab.id, { url: targetUrl, active: true });
      if (focusWindow) {
        await browser.windows.update(tab.windowId, { focused: true });
      }

      trackedTabs[key] = { tabId: tab.id, windowId: tab.windowId, lastHost: targetHost };
      await setTrackedTabs(trackedTabs);
      return true;
    } catch {
      delete trackedTabs[key];
      return false;
    }
  }

  async function performLookup(term, sourceTab) {
    const cleanTerm = typeof term === "string" ? term.trim() : "";
    if (!cleanTerm) return;

    const { settings, history } = await loadState();
    const targetUrl = core.buildLookupUrl(cleanTerm, settings);
    const targetHost = core.extractHost(targetUrl);

    await browser.storage.local.set({
      history: core.addToHistory(history, cleanTerm, core.MAX_HISTORY)
    });

    const trackedTabs = await getTrackedTabs();

    if (settings.openIn === "window") {
      if (settings.reuseTab && await tryReuse(trackedTabs, WINDOW_MODE_KEY, targetUrl, targetHost, { focusWindow: true })) {
        return;
      }

      const win = await browser.windows.create({ url: targetUrl, focused: true });
      const tab = win?.tabs?.[0];
      if (tab?.id != null && win?.id != null) {
        trackedTabs[WINDOW_MODE_KEY] = { tabId: tab.id, windowId: win.id, lastHost: targetHost };
        await setTrackedTabs(trackedTabs);
      }
      return;
    }

    const windowId = typeof sourceTab?.windowId === "number" ? sourceTab.windowId : undefined;
    const windowKey = windowId !== undefined ? String(windowId) : null;

    if (settings.reuseTab && windowKey && await tryReuse(trackedTabs, windowKey, targetUrl, targetHost, { targetWindowId: windowId })) {
      return;
    }

    const createProps = { url: targetUrl, active: true };
    if (typeof sourceTab?.index === "number") createProps.index = sourceTab.index + 1;
    if (windowId !== undefined) createProps.windowId = windowId;

    const tab = await browser.tabs.create(createProps);
    if (tab?.id != null && tab?.windowId != null) {
      trackedTabs[String(tab.windowId)] = { tabId: tab.id, windowId: tab.windowId, lastHost: targetHost };
      await setTrackedTabs(trackedTabs);
    }
  }

  browser.runtime.onInstalled.addListener(initBackground);
  browser.runtime.onStartup.addListener(initBackground);

  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.enabled) {
      updateBadge(Boolean(changes.enabled.newValue));
    }
  });

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== CONTEXT_MENU_ID) return;
    const term = core.sanitizeContextMenuSelection(info.selectionText);
    if (term) await performLookup(term, tab);
  });

  browser.runtime.onMessage.addListener((msg, sender) => {
    if (!msg || typeof msg.term !== "string") return;

    if (msg.type === "LOOKUP") {
      return performLookup(msg.term, sender.tab);
    }
    if (msg.type === "LOOKUP_FROM_POPUP") {
      return browser.tabs
        .query({ active: true, currentWindow: true })
        .then((tabs) => performLookup(msg.term, tabs[0] || null));
    }
  });

  browser.tabs.onRemoved.addListener(async (closedTabId) => {
    const trackedTabs = await getTrackedTabs();
    let changed = false;
    for (const [key, entry] of Object.entries(trackedTabs)) {
      if (entry?.tabId === closedTabId) {
        delete trackedTabs[key];
        changed = true;
      }
    }
    if (changed) await setTrackedTabs(trackedTabs);
  });
})();
