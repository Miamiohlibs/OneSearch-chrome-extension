import { SCOPES, getScope } from "../lib/primo.js";
import { getSettings, saveSettings } from "../lib/settings.js";

const $ = (id) => document.getElementById(id);
const scopeSel = $("defaultScope");
for (const s of SCOPES) scopeSel.add(new Option(s.label, s.id));

let timer;
function saved() {
  $("status").textContent = "Saved.";
  clearTimeout(timer);
  timer = setTimeout(() => ($("status").textContent = ""), 1500);
}

const s = await getSettings();
scopeSel.value = getScope(s.defaultScope).id;
$("onlineOnly").checked = s.onlineOnly;
$("peerReviewed").checked = s.peerReviewed;
$("rememberPopup").checked = s.rememberPopup;

scopeSel.addEventListener("change", () => saveSettings({ defaultScope: scopeSel.value }).then(saved));
for (const id of ["onlineOnly", "peerReviewed", "rememberPopup"]) {
  $(id).addEventListener("change", (e) => {
    const patch = { [id]: e.target.checked };
    if (id === "rememberPopup" && !e.target.checked) patch.popupLast = null;
    saveSettings(patch).then(saved);
  });
}

$("shortcuts").addEventListener("click", (e) => {
  e.preventDefault();
  // Firefox 137+ opens its own shortcut manager; it can't open chrome:// pages.
  if (chrome.commands?.openShortcutSettings) chrome.commands.openShortcutSettings();
  else chrome.tabs.create({ url: "chrome://extensions/shortcuts" }).catch(() => {});
});
