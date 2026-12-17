// User settings stored in chrome.storage.sync.
import { DEFAULT_SCOPE } from "./primo.js";

export const DEFAULTS = {
  defaultScope: DEFAULT_SCOPE, // used by right-click "Search" items and the keyboard shortcut
  onlineOnly: false,
  peerReviewed: false,
  rememberPopup: true, // popup reopens with the last scope and filters used
  popupLast: null, // { defaultScope, onlineOnly, peerReviewed, resourceType } from the last popup search
};

export async function getSettings() {
  const stored = await chrome.storage.sync.get(DEFAULTS);
  return { ...DEFAULTS, ...stored };
}

export function saveSettings(patch) {
  return chrome.storage.sync.set(patch);
}
