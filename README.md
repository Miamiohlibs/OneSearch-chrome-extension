# Miami OneSearch – Chrome and Firefox extension (v0.1.4, alpha draft 4)

Highlight a title, author, citation (APA, MLA, Chicago, IEEE, CSE, Vancouver, ACS), DOI or ISBN on any web page and search Miami University Libraries' OneSearch (Primo NDE). Results open in a new tab.

## Installation

### Chrome

- From the [releases section](https://github.com/Miamiohlibs/OneSearch-chrome-extension/releases), download the zip file from the assets of the latest version
- Unzip its contents to your desktop.
- In Chrome (or other Chrome-based browser), go to [chrome://extensions](chrome://extensions)
- Turn on Developer mode (top right corner)
- click Load unpacked (top left), and select the unzipped folder from your desktop.
- Pin the extension so it's visible from all webpages/browser windows  (puzzle-piece icon → pin).

### Firefox (128 or later)

The same zip works in Firefox. Until the add-on is signed by Mozilla, it can only be loaded temporarily: **Firefox removes it every time it restarts**, so repeat these steps after each restart.

- Download and unzip the latest release zip, as for Chrome.
- In Firefox, go to `about:debugging#/runtime/this-firefox`.
- Click **Load Temporary Add-on…** and select `manifest.json` inside the unzipped folder.
- Pin it from the extensions (puzzle-piece) menu → gear icon → **Pin to Toolbar**.
- To change the keyboard shortcuts, use the link on the extension's options page, or `about:addons` → gear icon → **Manage Extension Shortcuts**.

## Ways to search

| How | What happens |
| --- | --- |
| Right-click selected text → **Search Miami OneSearch** | Choose *Search for "…"* (auto-detect), *as a title*, *as an author*, or a specific place: Miami Libraries Search, OhioLINK Search, or Articles and More. |
| Toolbar icon | Popup opens with the selected text filled in. Pick *As* (Auto-detect / Title / Author), *In* (all 9 scopes) and the two filters. Enter searches; Shift+Enter adds a line. |
| `Alt+Shift+L` | Searches the selected text with the default settings. |
| `Alt+Shift+O` | Opens the popup. |

## Highlighted text is searched in this order...

When you highlight or copy text or a citation, the extension's javascript will scan for the following data in this order: 

- DOI
- ISBN
- ISSN
- citation — APA, MLA, Chicago, IEEE, CSE, Vancouver, and ACS: title + author as an advanced search
- citation keywords with years, volumes and pages removed
- plain keywords.

## Primo parameters (verified against our NDE site, 2026-12-08)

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

## Potential improvements in future versions

- Ability to read additional citation formats
- Adding ability to narrow search to specific format types– book, article, etc
- Adding the ability to search within iframes and apps embedded within your browser.
- Adding ability to search other OhioLink libraries via a dropdown in settings.
- Uploading the extension to the Google store for one-click installation. Potentially pushing extension to library computers automatically.
- Sign the Firefox version with Mozilla so it installs permanently (unlisted signing in the release workflow, or a listing on addons.mozilla.org).
- Create a version of this search for Safari.
