import { SCOPES, RESOURCE_TYPES, DEFAULT_RESOURCE_TYPE, buildSearchUrl, getScope } from "../lib/primo.js";
import { analyze } from "../lib/detect.js";
import { getSettings, saveSettings } from "../lib/settings.js";
import { readSelection } from "../lib/selection.js";

const $ = (id) => document.getElementById(id);
const els = {
  form: $("search-form"),
  terms: $("terms"),
  mode: $("mode"),
  scope: $("scope"),
  onlineOnly: $("onlineOnly"),
  peerReviewed: $("peerReviewed"),
  resourceType: $("resourceType"),
  detected: $("detected"),
  go: $("go"),
};

for (const s of SCOPES) els.scope.add(new Option(s.label, s.id));
for (const t of RESOURCE_TYPES) els.resourceType.add(new Option(t.label, t.id));

function describe() {
  const plan = analyze(els.terms.value, els.mode.value);
  els.go.disabled = plan.kind === "empty";
  els.detected.textContent = "";
  if (plan.kind === "empty") return plan;
  const b = document.createElement("strong");
  b.textContent = "Will search: ";
  els.detected.append(b, plan.summary);
  return plan;
}

async function init() {
  const settings = await getSettings();
  const last = settings.rememberPopup && settings.popupLast ? settings.popupLast : settings;
  els.scope.value = getScope(last.defaultScope).id;
  els.onlineOnly.checked = !!last.onlineOnly;
  els.peerReviewed.checked = !!last.peerReviewed;
  els.resourceType.value = RESOURCE_TYPES.some((t) => t.id === last.resourceType)
    ? last.resourceType
    : DEFAULT_RESOURCE_TYPE;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  globalThis.currentTab = tab;
  if (tab?.id != null) {
    const sel = (await readSelection(tab.id)).trim();
    if (sel) els.terms.value = sel;
  }
  describe();
  els.terms.focus();
  els.terms.select();
}

els.terms.addEventListener("input", describe);
els.mode.addEventListener("change", describe);

// Enter searches; Shift+Enter adds a line.
els.terms.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    els.form.requestSubmit();
  }
});

els.form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const plan = describe();
  if (plan.kind === "empty") return;
  const url = buildSearchUrl({
    terms: plan.terms,
    clauses: plan.clauses,
    scopeId: els.scope.value,
    onlineOnly: els.onlineOnly.checked,
    peerReviewed: els.peerReviewed.checked,
    resourceType: els.resourceType.value,
  });
  if (!url) return;

  const settings = await getSettings();
  if (settings.rememberPopup) {
    await saveSettings({
      popupLast: {
        defaultScope: els.scope.value,
        onlineOnly: els.onlineOnly.checked,
        peerReviewed: els.peerReviewed.checked,
        resourceType: els.resourceType.value,
      },
    });
  }

  const tab = globalThis.currentTab;
  const props = { url };
  if (tab && tab.index >= 0) {
    props.index = tab.index + 1;
    props.openerTabId = tab.id;
  }
  await chrome.tabs.create(props);
  window.close();
});

$("open-options").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

init();
