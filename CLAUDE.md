# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Browser extension for Chrome and Firefox (Manifest V3, plain JavaScript ES modules, no build step, no dependencies). It searches Miami University Libraries' OneSearch (Ex Libris Primo NDE) for text the user has highlighted. Results open in a new tab next to the current one.

## Commands

- Run tests: `node tests/detect.test.mjs`. This is a single self-contained script: it prints a PASS/FAIL line per case and exits 1 on any failure. There is no test framework, so to add a case, append an entry to the `cases` array (`[input, expectedKind, expectedTitleOrTermsSubstring, expectedAuthor, expectedFormat]`; the last three are optional, and `expectedFormat` is checked against the `(IEEE)`-style label in the summary). The script also runs speed guards: `analyze()` and `parseCitation()` on ~50,000-character hostile inputs must each finish in under 250 ms.
- Run the extension: open `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and pick the repo root. After editing `background.js`, click the reload icon on the extension card; popup and options changes show up the next time they open.
- There is no lint or build. The files ship as-is (`tests/` doesn't need to go in the store package).

## Architecture

There are three entry points, all built on the same `lib/` modules:
- `background.js`: the service worker (`"type": "module"`). It builds the right-click submenu on install/startup and handles the `search-selection` command (Alt+Shift+L). `_execute_action` (Alt+Shift+O) opens the popup and is handled by Chrome.
- `popup/popup.js`: reads the selection into a textarea, shows a live "Will search: …" preview from `analyze()`, and lets the user choose mode, scope, filters and resource type.
- `options/options.js`: edits the settings stored in `chrome.storage.sync`.

All three follow the same pipeline: **text → `analyze()` → plan → `buildSearchUrl()` → `chrome.tabs.create`**.

- `lib/detect.js`, `analyze(text, mode)`: returns a plan `{kind, terms?, clauses?, summary}`. In `smart` mode, detection runs in this fixed order: DOI → ISBN (checksum-validated) → ISSN (checksum-validated) → citation (APA/MLA/Chicago/IEEE/CSE/Vancouver/ACS, parsed into a title clause plus the first author's surname; a leading reference number like `[1]`, `(1)` or `1.` is ignored; an ACS reference with no article title falls through to citation keywords; the summary names the format, e.g. `Citation (ACS) → …`) → citation keywords (years, volumes and pages removed) → plain keywords. A selection that is only an IEEE in-text number (`[1]`, `[2], [5]–[7]`) returns `kind: "empty"` with a hint to select the reference-list entry, because it can't be searched. `title`/`author` modes skip detection. A plan carries either `terms` (basic search) or `clauses` (advanced search). `analyze()` only looks at the first `MAX_INPUT_LENGTH` (2,000) characters, so a whole-page selection can't stall the service worker or the popup preview. Formats recognised by their author list (IEEE, CSE/Vancouver, ACS) are entries in the `FORMATS` table (`authors` regex, `surname()`, `title()`), tried in order; APA/MLA/Chicago are the generic rules used when none matches. To add a format, add an entry there plus test cases, and keep each regex and title rule linear (the speed guards catch quadratic ones). Name patterns use `\p{Lu}`/`\p{L}` with the `u` flag so non-ASCII names match.
- `lib/primo.js`: the only place that knows Primo's URL format. It holds the base URL, the view ID (`vid`), the `SCOPES` table (tab/search_scope pairs ported from `primoScopeSwitch()` in the library website's `SearchBox.astro`; `inMenu` controls which scopes appear in the right-click menu) and the field codes (`author` → `creator`). If the NDE view ID changes, edit only this file.
- `lib/selection.js`: injects a function with `chrome.scripting.executeScript` (using `activeTab`, with no host permissions) to read the selection, including text selected inside input/textarea fields. It returns `""` on pages where injection isn't allowed (chrome://, the Web Store, the PDF viewer).
- `lib/settings.js`: defines `DEFAULTS` and the get/save helpers. `defaultScope` and the filters apply to the right-click menu and the shortcut. When `rememberPopup` is on, the popup restores `popupLast` instead.

## Primo NDE URL rules (verified against the live site, 2026-12-08)

- Basic search: `query=<plain text>`. Do **not** use the classic `any,contains,` prefix, because NDE treats it as literal search words.
- Advanced search: `query=title,contains,X,AND;creator,contains,Y&mode=advanced`. Because `,` and `;` are delimiters, `cleanTerm()` replaces them with spaces in user text (and caps terms at 400 characters).
- `pcAvailability=true` is the correct spelling (the website's `SearchBox.astro` has the typo `pcAvailabilty`).
- Filters: `facet=tlevel,include,online_resources` and `facet=tlevel,include,peer_reviewed`.
- "Everything" deliberately uses `search_scope=MyInst_and_CI` (to match the library website), not NDE's `everythingPlus`.
- Resource type (popup only, "Limit results to..."): `facet=rtype,include,books|articles|videos`, from the `RESOURCE_TYPES` table in `lib/primo.js`; "All Formats" (`any`, the default) adds nothing. The website sends `pfilter=rtype,exact,…` instead; the `facet` form is **not yet verified** on the live site, so if it doesn't filter, switch to `pfilter` there. A Crossref DOI lookup is planned for the next version.

## Constraints

- One codebase and one `manifest.json` serve **Chrome and Firefox 128+**. Keep it that way: `background` lists both `service_worker` (Chrome) and `scripts` (Firefox; each browser ignores the other's key), and `browser_specific_settings.gecko.id` is `libwebservices@miamioh.edu`, which must never change once a signed build exists. Use only APIs both browsers support through the `chrome.*` namespace, and feature-detect anything Firefox-only or Chrome-only (e.g. `chrome.commands.openShortcutSettings` in `options/options.js`). Check with `npx web-ext lint --source-dir . --ignore-files ".atlas/**" "tests/**" CLAUDE.md`: errors fail the release workflow; the `service_worker`, `openShortcutSettings` and `data_collection_permissions` messages are expected. Firefox testers load the release zip from `about:debugging` (temporary, removed on restart) until signing is set up.

- Permissions are limited to `contextMenus`, `storage`, `activeTab` and `scripting`, with **no host permissions**. Keep it that way.
- The icons are placeholders and must not use University marks. The publisher (`author` in `manifest.json`) is still to be decided.
