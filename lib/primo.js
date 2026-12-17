// Primo NDE search-URL builder for Miami University Libraries OneSearch.
// All parameters below were verified against the live NDE site on 2026-12-08.

export const PRIMO = {
  // NDE search page. The classic /discovery/search?vid=01OHIOLINK_MU:MU URL
  // redirects here, but advanced searches are only reliable against NDE directly.
  base: "https://ohiolink-mu.primo.exlibrisgroup.com/nde/search",
  vid: "01OHIOLINK_MU:MU_NDE26",
  lang: "en",
};

// Tab / search_scope pairs, ported from primoScopeSwitch() in SearchBox.astro.
// inMenu: shown in the right-click submenu (all scopes appear in the popup).
export const SCOPES = [
  { id: "Everything",         label: "Everything",                     tab: "Everything",          scope: "MyInst_and_CI",              inMenu: true },
  { id: "LibraryCatalog",     label: "Miami Libraries Search",         tab: "LibraryCatalog",      scope: "MyInstitution",              inMenu: true },
  { id: "OhioLink",           label: "OhioLINK Search",                tab: "New_Network_Catalog", scope: "New_Discovery_Network",      inMenu: true },
  { id: "CentralIndex",       label: "Articles and More",              tab: "CentralIndex",        scope: "CentralIndex",               inMenu: true },
  { id: "SpecialCollections", label: "Special Collections",            tab: "Special_Coll",        scope: "special_coll",               inMenu: false },
  { id: "Hamilton",           label: "Hamilton Library",               tab: "Ham_Library",         scope: "hamilton_library",           inMenu: false },
  { id: "Middletown",         label: "Middletown Library",             tab: "Mid_Library",         scope: "middletown_library",         inMenu: false },
  { id: "CourseReserves",     label: "Course Reserves",                tab: "CourseReserves",      scope: "CourseReserves",             inMenu: false },
  { id: "IMC",                label: "Instructional Materials Center", tab: "IMC",                 scope: "instructional_media_center", inMenu: false },
];

export const DEFAULT_SCOPE = "Everything";

// Resource-type limits, from the pfilter select in SearchBox.astro.
// Sent as facet=rtype,include,<value> (same syntax as the tlevel filters);
// "any" adds nothing to the URL.
export const RESOURCE_TYPES = [
  { id: "any",      label: "All Formats" },
  { id: "books",    label: "Books" },
  { id: "articles", label: "Articles" },
  { id: "videos",   label: "Video/Film" },
];

export const DEFAULT_RESOURCE_TYPE = "any";

// Primo field codes for advanced-search clauses.
export const FIELDS = { any: "any", title: "title", author: "creator" };

const MAX_TERM_LENGTH = 400;

export function getScope(id) {
  return SCOPES.find((s) => s.id === id) || SCOPES.find((s) => s.id === DEFAULT_SCOPE);
}

// Commas and semicolons are delimiters inside Primo's query parameter,
// so they are replaced with spaces in user text.
export function cleanTerm(text) {
  return String(text || "")
    .replace(/[“”‘’]/g, (c) => (c === "‘" || c === "’" ? "'" : '"'))
    .replace(/[,;]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TERM_LENGTH)
    .trim();
}

/**
 * Build a OneSearch URL.
 * @param {object} opts
 * @param {string} [opts.terms]   keyword search text (basic search)
 * @param {{field: "any"|"title"|"author", value: string}[]} [opts.clauses] advanced search, ANDed
 * @param {string} [opts.scopeId]
 * @param {boolean} [opts.onlineOnly]
 * @param {boolean} [opts.peerReviewed]
 * @param {string} [opts.resourceType] an id from RESOURCE_TYPES; "any" or unknown adds no filter
 */
export function buildSearchUrl({ terms, clauses, scopeId, onlineOnly, peerReviewed, resourceType } = {}) {
  const scope = getScope(scopeId);
  const parts = [
    ["vid", PRIMO.vid],
    ["lang", PRIMO.lang],
    ["tab", scope.tab],
    ["search_scope", scope.scope],
    ["pcAvailability", "true"],
  ];

  const usable = (clauses || [])
    .map((c) => ({ field: FIELDS[c.field] || "any", value: cleanTerm(c.value) }))
    .filter((c) => c.value);

  const isAdvanced = usable.length > 1 || (usable.length === 1 && usable[0].field !== "any");

  if (isAdvanced) {
    const q = usable.map((c) => `${c.field},contains,${c.value}`).join(",AND;");
    parts.push(["query", q], ["mode", "advanced"]);
  } else {
    const q = usable.length === 1 ? usable[0].value : cleanTerm(terms);
    if (!q) return null;
    parts.push(["query", q]);
  }

  if (onlineOnly) parts.push(["facet", "tlevel,include,online_resources"]);
  if (peerReviewed) parts.push(["facet", "tlevel,include,peer_reviewed"]);
  if (resourceType && resourceType !== DEFAULT_RESOURCE_TYPE && RESOURCE_TYPES.some((t) => t.id === resourceType)) {
    parts.push(["facet", `rtype,include,${resourceType}`]);
  }

  const qs = parts.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  return `${PRIMO.base}?${qs}`;
}
