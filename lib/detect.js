// Turns selected text into a search plan: DOI, ISBN, ISSN, parsed citation,
// or plain keywords. Pure functions, no browser APIs, so they can be unit tested in Node.

// Longest text analyze() looks at. Real citations are well under 1,000 characters;
// the cap keeps a whole-page selection from making the regexes below slow.
export const MAX_INPUT_LENGTH = 2000;

const DOI_RE = /\b(10\.\d{4,9}\/[^\s"'<>]+)/i;
const YEAR_RE = /\b(1[5-9]\d{2}|20\d{2})[a-z]?\b/; // "2019" or "2019a" (name-year disambiguation)
const URL_RE = /\bhttps?:\/\/\S+/gi;
// Reference-list number: IEEE "[1] ", ACS "(1) " or CSE/Vancouver "1. ".
const REF_NUMBER_RE = /^(?:\[\d{1,4}\]\s*|\(\d{1,4}\)\s*|\d{1,4}\.\s+(?=\p{Lu}))/u;
const IN_TEXT_RE = /^\[\d{1,4}(?:\s*[-–,]\s*\d{1,4})*\](?:\s*[-–,]\s*\[\d{1,4}\])*$/; // "[1]", "[3-5]", "[2], [5]–[7]"

// Name pieces shared by the formats below. \p{Lu} / \p{L} so that names like
// "Ørsted" or "Łukasiewicz" match as well as ASCII ones.
const PARTICLE = String.raw`(?:(?:van|von|de|der|den|da|di|du|le|la)\s+)*`;
const SURNAME_WORD = String.raw`\p{Lu}[\p{L}'’-]+`;

// IEEE names put initials first: "J. Smith", "W.-K. Chen", "R. van der Berg".
const IEEE_INITIALS = String.raw`(?:\p{Lu}\p{Ll}?\.[\s-]?){1,3}`;
const IEEE_NAME = String.raw`${IEEE_INITIALS}\s*${PARTICLE}${SURNAME_WORD}`;

// CSE / Vancouver (biology, medicine) names put the surname first, then initials
// with no periods: "Smith J", "Jones KL", "van der Berg R".
const CSE_NAME = String.raw`${PARTICLE}${SURNAME_WORD}(?:\s${SURNAME_WORD})?\s\p{Lu}{1,3}`;

// ACS (chemistry) names are "Surname, Initials." and authors are separated by
// semicolons: "Le Couteur, P.; Burreson, J. Title ...".
const ACS_INITIALS = String.raw`\p{Lu}\p{Ll}?\.(?:[\s-]?\p{Lu}\p{Ll}?\.){0,2}`;
const ACS_NAME = String.raw`${PARTICLE}${SURNAME_WORD}(?:\s${SURNAME_WORD})?,\s${ACS_INITIALS}`;
// Tokens of an abbreviated journal name: "J. Am. Chem. Soc.", "Chem. Mater.", "Nature".
const JOURNAL_TOKEN_RE = /^(?:\p{Lu}[\p{L}'’-]*\.?|of|and|&|the|in|for|und|et|de)$/u;

const YEAR_LEAD_RE = /^(?:1[5-9]\d{2}|20\d{2})[a-z]?\.\s+/; // CSE name-year: "2011. "
const EDITION_RE = /,\s*\d+(?:st|nd|rd|th)\s+ed\..*$/; // ", 2nd ed. ..."

// ---------- identifiers ----------

export function findDoi(text) {
  const m = String(text).match(DOI_RE);
  if (!m) return null;
  return m[1].replace(/[.,;:)\]}>]+$/, "");
}

function isbn10Ok(d) {
  if (!/^\d{9}[\dX]$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (d[i] === "X" ? 10 : +d[i]) * (10 - i);
  return sum % 11 === 0;
}

function isbn13Ok(d) {
  if (!/^97[89]\d{10}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += +d[i] * (i % 2 ? 3 : 1);
  return sum % 10 === 0;
}

function issnOk(d) {
  if (!/^\d{7}[\dX]$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += +d[i] * (8 - i);
  const check = (11 - (sum % 11)) % 11;
  return (check === 10 ? "X" : String(check)) === d[7];
}

// An ISBN counts if it is labelled "ISBN" or is (nearly) the whole selection.
export function findIsbn(text) {
  const t = String(text);
  const candidates = [];
  const labelled = t.match(/ISBN(?:-1[03])?:?\s*([\dX][\dX\s-]{8,16}[\dX])/i);
  if (labelled) candidates.push(labelled[1]);
  if (t.replace(/[^\dXx]/g, "").length <= 13 && t.trim().length <= 20) candidates.push(t);
  for (const c of candidates) {
    const d = c.toUpperCase().replace(/[^\dX]/g, "");
    if (isbn13Ok(d) || isbn10Ok(d)) return d;
  }
  return null;
}

export function findIssn(text) {
  const t = String(text).trim();
  const labelled = t.match(/(?:e-?)?ISSN:?\s*(\d{4}-?\d{3}[\dXx])/i);
  const bare = /^\d{4}-\d{3}[\dXx]$/.test(t) ? t : null;
  const raw = (labelled && labelled[1]) || bare;
  if (!raw) return null;
  const d = raw.toUpperCase().replace(/-/g, "");
  return issnOk(d) ? `${d.slice(0, 4)}-${d.slice(4)}` : null;
}

// ---------- citations ----------

const NOT_SENTENCE_END = /^(?:\p{Lu}|\p{Lu}\.\p{Lu}|Jr|Sr|St|Dr|Mr|Mrs|Ms|Ed|Eds|ed|eds|et al|al|Vol|vol|No|no|pp|p|U\.S|U\.K)$/u;

// Split on ". " but not after initials ("Steven D. Levitt") or common abbreviations.
function sentences(text) {
  const out = [];
  let start = 0;
  const re = /(\S+?)([.?!])\s+/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[2] === "." && NOT_SENTENCE_END.test(m[1].replace(/^[("“]/, ""))) continue;
    out.push(text.slice(start, m.index + m[1].length + 1).trim());
    start = re.lastIndex;
  }
  const rest = text.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

// ACS: the text after the author list holds the title, if the reference has one
// (many ACS journals leave article titles out). Returns null when there is none.
function acsTitle(rest) {
  // Chapter: "Chapter Title. In Book Title; Editor, A., Ed.; ..."
  const chapter = rest.match(/^([^;]+?)\.\s+In\s/);
  if (chapter) return chapter[1];
  // Book: "Book Title, 2nd ed.; Publisher: City, Year."
  const semi = rest.indexOf(";");
  const dot = rest.search(/\.\s/);
  if (semi >= 0 && (dot < 0 || semi < dot)) return rest.slice(0, semi).replace(/,\s*\d+(?:st|nd|rd|th)\s+ed\.?$/, "");
  // Journal: "Article Title. Abbrev. Journal Year, Volume, Pages."
  const yearAt = rest.search(/\s(?:1[5-9]\d{2}|20\d{2}),\s*\d/);
  if (yearAt < 0) return null;
  const words = rest.slice(0, yearAt).trim().split(/\s+/);
  // One pass from the right: words[journalStart..] all look like a journal abbreviation.
  let journalStart = words.length;
  while (journalStart > 0 && JOURNAL_TOKEN_RE.test(words[journalStart - 1])) journalStart--;
  // The title is at least two words and ends at the first "." whose following words
  // are all journal; the journal itself must not be empty.
  for (let i = Math.max(1, journalStart - 1); i < words.length - 1; i++) {
    if (words[i].endsWith(".")) return words.slice(0, i + 1).join(" ").slice(0, -1);
  }
  return null; // journal name only, no article title
}

// Citation formats recognised by their author list, tried in order. Each gives:
//   authors: regex for the author list at the start (group 1 = first author)
//   surname(firstAuthor): the first author's surname
//   title(rest): the title, from the text after the author list (null if none)
// APA, MLA and Chicago have no entry: they are parsed by the generic rules in
// parseCitation() when no format here matches.
const FORMATS = [
  {
    name: "IEEE",
    authors: new RegExp(
      String.raw`^(${IEEE_NAME})(?:,\s+${IEEE_NAME})*(?:,?\s+and\s+${IEEE_NAME})?(?:,?\s+et\s+al\.)?,\s+`,
      "u",
    ),
    surname: (first) => first.replace(new RegExp(String.raw`^${IEEE_INITIALS}\s*`, "u"), ""),
    // Book: "J. Smith, Title, 2nd ed. City, ST, USA: Publisher, 2023." (articles use a quoted title)
    title: (rest) => sentences(rest.replace(EDITION_RE, ""))[0],
  },
  {
    name: "CSE/Vancouver",
    // Author list ends with the period before the title (or before the year, in CSE name-year).
    authors: new RegExp(String.raw`^(${CSE_NAME})(?:,\s+${CSE_NAME})*(?:,\s+et\s+al)?\.\s+`, "u"),
    surname: (first) => first.replace(/\s\p{Lu}{1,3}$/u, ""),
    title: (rest) => sentences(rest.replace(YEAR_LEAD_RE, ""))[0],
  },
  {
    name: "ACS",
    // The lookahead keeps APA ("Levitt, S. D., & Dubner" or "Hart, S. (2019)") from matching.
    authors: new RegExp(
      String.raw`^(${ACS_NAME})(?:;\s+${ACS_NAME})*(?:;?\s+and\s+${ACS_NAME})?(?:;?\s+et\s+al\.)?\s+(?!\p{Lu}\p{Ll}?\.,|[(&])`,
      "u",
    ),
    surname: (first) => first.split(",")[0],
    title: acsTitle,
  },
];

// The first format whose author list starts the text, with its match.
function matchFormat(t) {
  for (const format of FORMATS) {
    const m = t.match(format.authors);
    if (m) return { format, m };
  }
  return null;
}

export function looksLikeCitation(text) {
  const t = String(text).trim();
  const words = t.split(/\s+/).length;
  if (words < 6 || !(YEAR_RE.test(t) || /\(n\.d\.\)/.test(t))) return false;
  if (matchFormat(t.replace(REF_NUMBER_RE, ""))) return true;
  const hasQuote = /["“][^"”]{8,}["”]/.test(t);
  const hasAuthorLead = /^\p{Lu}[\p{L}'’-]+,\s/u.test(t);
  const periodCount = (t.match(/\.\s/g) || []).length;
  return hasQuote || (hasAuthorLead && periodCount >= 2) || periodCount >= 3;
}

function tidyTitle(title) {
  let t = title
    .replace(/^["“‘']+|["”’']+$/g, "")
    .replace(/[.,;:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  const words = t.split(" ");
  if (words.length > 12) {
    // Long title: keep the main title (before a colon) or the first 12 words.
    const main = t.split(":")[0].trim();
    t = main.split(" ").length >= 3 && main.split(" ").length <= 12 ? main : words.slice(0, 12).join(" ");
  }
  return t;
}

/** @returns {{title: string|null, author: string|null, format: string}} */
export function parseCitation(text) {
  const t = String(text).replace(URL_RE, " ").replace(/\s+/g, " ").trim().replace(REF_NUMBER_RE, "");
  const hit = matchFormat(t);

  // Author: the format's own rule, else a leading "Surname," (APA, MLA, Chicago bibliography).
  let author = null;
  if (hit) author = hit.format.surname(hit.m[1]);
  else {
    const a = t.match(/^(\p{Lu}[\p{L}'’-]+(?:[ -]\p{Lu}[\p{L}'’-]+)?),\s/u);
    if (a && !/^(The|A|An)$/.test(a[1])) author = a[1];
  }

  let title = null;
  let generic = "MLA/Chicago";

  // 1. Quoted title (MLA / Chicago / IEEE articles and chapters).
  const q = t.match(/["“]([^"”]{8,}?)[.,]?["”]/);
  if (q) title = q[1];

  // 2. APA: title follows "(2019)." or "(2019, March 3)."
  if (!title) {
    const apa = t.match(/\(\s*(?:1[5-9]\d{2}|20\d{2}|n\.d\.)[a-z]?(?:,[^)]*)?\)\.?\s+(.+)/);
    if (apa) {
      title = sentences(apa[1])[0];
      generic = "APA";
    }
  }

  // 3. The matched format's own title rule.
  if (!title && hit) title = hit.format.title(t.slice(hit.m[0].length));

  // 4. MLA / Chicago book: "Author. Title. Publisher, Year."
  //    Only without a format: a title-less ACS reference would yield a journal fragment ("Mater.").
  if (!title && !hit && author) {
    const s = sentences(t);
    if (s.length >= 2) title = s[1];
  }

  return { title: title ? tidyTitle(title) || null : null, author, format: hit ? hit.format.name : generic };
}

// Fallback for citation-ish text: drop the noise that defeats keyword search.
export function stripCitationNoise(text) {
  return String(text)
    .replace(URL_RE, " ")
    .replace(/\bdoi:\s*\S+/gi, " ")
    .replace(/\bRetrieved (?:from|on)\b[^.]*\.?/gi, " ")
    .replace(/\(\s*(?:1[5-9]\d{2}|20\d{2})[^)]*\)/g, " ")
    .replace(/\b(?:vol|no|pp?|ed|eds|edn)\.\s*/gi, " ")
    .replace(/\b\d+(?:[-–]\d+)?\b/g, " ")
    .replace(/[^\p{L}\p{N}'\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------- main entry ----------

/**
 * @param {string} text  selected or typed text (only the first MAX_INPUT_LENGTH characters are used)
 * @param {"smart"|"title"|"author"} mode
 * @returns {{kind: string, clauses?: {field:string,value:string}[], terms?: string, summary: string}}
 */
export function analyze(text, mode = "smart") {
  const raw = String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_INPUT_LENGTH)
    .trim();
  if (!raw) return { kind: "empty", summary: "Nothing to search" };
  if (IN_TEXT_RE.test(raw))
    return { kind: "empty", summary: "In-text citation number: select the matching entry in the reference list" };

  if (mode === "title") return { kind: "title", clauses: [{ field: "title", value: raw }], summary: `Title: ${raw}` };
  if (mode === "author") return { kind: "author", clauses: [{ field: "author", value: raw }], summary: `Author: ${raw}` };

  const doi = findDoi(raw);
  if (doi) return { kind: "doi", terms: doi, summary: `DOI ${doi}` };

  const isbn = findIsbn(raw);
  if (isbn) return { kind: "isbn", terms: isbn, summary: `ISBN ${isbn}` };

  const issn = findIssn(raw);
  if (issn) return { kind: "issn", terms: issn, summary: `ISSN ${issn}` };

  if (looksLikeCitation(raw)) {
    const { title, author, format } = parseCitation(raw);
    if (title) {
      const clauses = [{ field: "title", value: title }];
      if (author) clauses.push({ field: "author", value: author });
      return {
        kind: "citation",
        clauses,
        summary: `Citation (${format}) → title “${title}”` + (author ? `, author ${author}` : ""),
      };
    }
    const cleaned = stripCitationNoise(raw);
    return { kind: "citation-keywords", terms: cleaned, summary: `Citation keywords: ${cleaned}` };
  }

  const terms = raw.replace(URL_RE, " ").trim();
  return { kind: "keywords", terms, summary: `Keywords: ${terms}` };
}
