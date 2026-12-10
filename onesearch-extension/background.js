// Service worker: right-click menu and keyboard shortcut.
import { SCOPES, buildSearchUrl, getScope } from "./lib/primo.js";
import { analyze } from "./lib/detect.js";
import { getSettings } from "./lib/settings.js";
import { readSelection } from "./lib/selection.js";

const ROOT = "onesearch";

function buildMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: ROOT, title: "Search Miami OneSearch", contexts: ["selection"] });
    chrome.contextMenus.create({ parentId: ROOT, id: "smart", title: "Search for “%s”", contexts: ["selection"] });
    chrome.contextMenus.create({ parentId: ROOT, id: "title", title: "Search as a title", contexts: ["selection"] });
    chrome.contextMenus.create({ parentId: ROOT, id: "author", title: "Search as an author", contexts: ["selection"] });
    chrome.contextMenus.create({ parentId: ROOT, id: "sep", type: "separator", contexts: ["selection"] });
    for (const s of SCOPES.filter((s) => s.inMenu && s.id !== "Everything")) {
      chrome.contextMenus.create({ parentId: ROOT, id: `scope:${s.id}`, title: `Search in ${s.label}`, contexts: ["selection"] });
    }
  });
}

chrome.runtime.onInstalled.addListener(buildMenus);
chrome.runtime.onStartup.addListener(buildMenus);

async function runSearch(text, { mode = "smart", scopeId, tab } = {}) {
  const settings = await getSettings();
  const plan = analyze(text, mode);
  if (plan.kind === "empty") return;
  const url = buildSearchUrl({
    terms: plan.terms,
    clauses: plan.clauses,
    scopeId: getScope(scopeId || settings.defaultScope).id,
    onlineOnly: settings.onlineOnly,
    peerReviewed: settings.peerReviewed,
  });
  if (!url) return;
  const props = { url };
  if (tab && tab.index >= 0) {
    props.index = tab.index + 1;
    props.openerTabId = tab.id;
  }
  chrome.tabs.create(props);
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const text = info.selectionText;
  if (!text) return;
  const id = String(info.menuItemId);
  if (id === "smart") runSearch(text, { tab });
  else if (id === "title") runSearch(text, { mode: "title", tab });
  else if (id === "author") runSearch(text, { mode: "author", tab });
  else if (id.startsWith("scope:")) runSearch(text, { scopeId: id.slice(6), tab });
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== "search-selection" || !tab) return;
  const text = await readSelection(tab.id);
  if (text.trim()) runSearch(text, { tab });
  else chrome.action.openPopup?.().catch(() => {});
});
