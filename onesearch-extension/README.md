# Miami OneSearch – Chrome extension (v0.1.0, first draft)

Highlight a title, author, citation, DOI or ISBN on any web page and search
Miami University Libraries' OneSearch (Primo NDE). Results open in a new tab.

## Try it

1. Unzip the folder.
2. In Chrome, go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and pick the unzipped folder.
3. Pin the extension (puzzle-piece icon → pin).

## Ways to search

| How | What happens |
| --- | --- |
| Right-click selected text → **Search Miami OneSearch** | Choose *Search for "…"* (auto-detect), *as a title*, *as an author*, or a specific place: Miami Libraries Search, OhioLINK Search, or Articles and More. |
| Toolbar icon | Popup opens with the selected text filled in. Pick *As* (Auto-detect / Title / Author), *In* (all 9 scopes) and the two filters. Enter searches; Shift+Enter adds a line. |
| `Alt+Shift+L` | Searches the selected text with the default settings. |
| `Alt+Shift+O` | Opens the popup. |

## Auto-detect

In order: DOI → ISBN (checksum-validated) → ISSN → citation (APA, MLA, Chicago:
title + first author's surname as an advanced search) → citation keywords with
years, volumes and pages removed → plain keywords.

## Primo parameters (verified against the live NDE site, 2026-12-08)

- Base: `https://ohiolink-mu.primo.exlibrisgroup.com/nde/search`, `vid=01OHIOLINK_MU:MU_NDE26`.
  The classic `/discovery/search?vid=01OHIOLINK_MU:MU` URL redirects there.
- Basic search: `query=<plain text>`. On NDE the classic `any,contains,` prefix is
  treated as literal search words, so it is not used.
- Advanced search: `query=title,contains,X,AND;creator,contains,Y&mode=advanced`.
- Commas and semicolons in user text are replaced with spaces (`;` separates advanced clauses).
- Filters: `facet=tlevel,include,online_resources` and `facet=tlevel,include,peer_reviewed`.
- `pcAvailability=true` (spelling corrected from `pcAvailabilty` in SearchBox.astro).
- No `pfilter` (format) in this draft.
- All nine tab/search_scope pairs from SearchBox.astro work on NDE. Note: NDE's own
  "Everything" uses `search_scope=everythingPlus`, which returns fewer results
  than `MyInst_and_CI`; this draft keeps `MyInst_and_CI` to match the website.

All of these live in `lib/primo.js`. If the view ID changes (for example a new
`MU_NDE` suffix), that file is the only one to edit.

## Files

```
manifest.json        Manifest V3; permissions: contextMenus, storage, activeTab, scripting (no host access)
background.js        right-click menu + keyboard shortcut
lib/primo.js         URL builder + scope table
lib/detect.js        DOI / ISBN / ISSN / citation detection
lib/selection.js     reads the selection from the current tab
lib/settings.js      chrome.storage.sync settings
popup/               toolbar popup
options/             settings page
icons/               placeholder icons (not University marks)
tests/               node tests/detect.test.mjs  (not needed in the store package)
```

## Not in this draft

Format filter (`pfilter`), Crossref DOI lookup (next version), store listing and
publisher details (publisher TBD: see `author` in manifest.json).
