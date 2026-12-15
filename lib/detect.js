// Turns selected text into a search plan: DOI, ISBN, ISSN, parsed citation,
// or plain keywords. Pure functions, no browser APIs, so they can be unit tested in Node.

const DOI_RE = /\b(10\.\d{4,9}\/[^\s"'<>]+)/i;
const YEAR_RE = /\b(1[5-9]\d{2}|20\d{2})[a-z]?\b/; // "2019" or "2019a" (name-year disambiguation)
const URL_RE = /\bhttps?:\/\/\S+/gi;
// Reference-list number: IEEE "[1] " or CSE/Vancouver "1. ".
const REF_NUMBER_RE = /^(?:\[\d{1,4}\]\s*|\d{1,4}\.\s+(?=\p{Lu}))/u;
const IN_TEXT_RE = /^\[\d{1,4}(?:\s*[-–,]\s*\d{1,4})*\](?:\s*[-–,]\s*\[\d{1,4}\])*$/; // "[1]", "[3-5]", "[2], [5]–[7]"

// IEEE names put initials first: "J. Smith", "W.-K. Chen", "R. van der Berg".
const IEEE_INITIALS = String.raw`(?:[A-Z][a-z]?\.[\s-]?){1,3}`;
const IEEE_NAME = String.raw`${IEEE_INITIALS}\s*(?:(?:van|von|de|der|den|da|di|du|le|la)\s+)*[A-Z][\p{L}'’-]+`;
// The whole IEEE author list, up to and including the comma before the title.
const IEEE_AUTHORS_RE = new RegExp(
  String.raw`^(${IEEE_NAME})(?:,\s+${IEEE_NAME})*(?:,?\s+and\s+${IEEE_NAME})?(?:,?\s+et\s+al\.)?,\s+`,
  "u",
);

// CSE / Vancouver (biology, medicine) names put the surname first, then initials
// with no periods: "Smith J", "Jones KL", "van der Berg R".
const CSE_NAME = String.raw`(?:(?:van|von|de|der|den|da|di|du|le|la)\s+)*[A-Z][\p{L}'’-]+(?:\s[A-Z][\p{L}'’-]+)?\s[A-Z]{1,3}`;
// The whole CSE author list, up to and including the period before the title
// (or before the year, in CSE name-year).
const CSE_AUTHORS_RE = new RegExp(String.raw`^(${CSE_NAME})(?:,\s+${CSE_NAME})*(?:,\s+et\s+al)?\.\s+`, "u");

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

const NOT_SENTENCE_END = /^(?:[A-Z]|[A-Z]\.[A-Z]|Jr|Sr|St|Dr|Mr|Mrs|Ms|Ed|Eds|ed|eds|et al|al|Vol|vol|No|no|pp|p|U\.S|U\.K)$/;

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

export function looksLikeCitation(text) {
  const t = String(text).trim();
  const words = t.split(/\s+/).length;
  if (words < 6 || !(YEAR_RE.test(t) || /\(n\.d\.\)/.test(t))) return false;
  const hasQuote = /["“][^"”]{8,}["”]/.test(t);
  const hasAuthorLead = /^[A-Z][\p{L}'’-]+,\s/u.test(t);
  const periodCount = (t.match(/\.\s/g) || []).length;
  const unnumbered = t.replace(REF_NUMBER_RE, "");
  if (IEEE_AUTHORS_RE.test(unnumbered) || CSE_AUTHORS_RE.test(unnumbered)) return true;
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

export function parseCitation(text) {
  const t = String(text).replace(URL_RE, " ").replace(/\s+/g, " ").trim().replace(REF_NUMBER_RE, "");
  const ieee = t.match(IEEE_AUTHORS_RE);
  const cse = ieee ? null : t.match(CSE_AUTHORS_RE);

  let author = null;
  // CSE / Vancouver goes first: "Smith JK, ..." would otherwise read as surname "Smith JK".
  if (cse) author = cse[1].replace(/\s[A-Z]{1,3}$/, "");
  // Author: leading "Surname," (APA, MLA, Chicago bibliography).
  const a = t.match(/^([A-Z][\p{L}'’-]+(?:[ -][A-Z][\p{L}'’-]+)?),\s/u);
  if (!author && a && !/^(The|A|An)$/.test(a[1])) author = a[1];
  // IEEE: first author's surname, without the initials.
  if (!author && ieee) author = ieee[1].replace(new RegExp(`^${IEEE_INITIALS}\\s*`), "");

  let title = null;

  // 1. Quoted title (MLA / Chicago articles and chapters).
  const q = t.match(/["“]([^"”]{8,}?)[.,]?["”]/);
  if (q) title = q[1];

  // 2. APA: title follows "(2019)." or "(2019, March 3)."
  if (!title) {
    const apa = t.match(/\(\s*(?:1[5-9]\d{2}|20\d{2}|n\.d\.)[a-z]?(?:,[^)]*)?\)\.?\s+(.+)/);
    if (apa) title = sentences(apa[1])[0];
  }

  // 3. IEEE book: "J. Smith, Title, 2nd ed. City, ST, USA: Publisher, 2023."
  if (!title && ieee) {
    const rest = t.slice(ieee[0].length).replace(/,\s*\d+(?:st|nd|rd|th)\s+ed\..*$/, "");
    title = sentences(rest)[0];
  }

  // 4. CSE / Vancouver: the title is the sentence after the author list,
  //    skipping the year in CSE name-year ("Smith J. 2011. Title. ...").
  if (!title && cse) {
    const rest = t.slice(cse[0].length).replace(/^(?:1[5-9]\d{2}|20\d{2})[a-z]?\.\s+/, "");
    title = sentences(rest)[0];
  }

  // 5. MLA / Chicago book: "Author. Title. Publisher, Year."
  if (!title && author) {
    const s = sentences(t);
    if (s.length >= 2) title = s[1];
  }

  title = title ? tidyTitle(title) : null;
  if (title && title.split(" ").length < 1) title = null;
  return { title, author };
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
 * @param {string} text  selected or typed text
 * @param {"smart"|"title"|"author"} mode
 * @returns {{kind: string, clauses?: {field:string,value:string}[], terms?: string, summary: string}}
 */
export function analyze(text, mode = "smart") {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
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
    const { title, author } = parseCitation(raw);
    if (title) {
      const clauses = [{ field: "title", value: title }];
      if (author) clauses.push({ field: "author", value: author });
      return {
        kind: "citation",
        clauses,
        summary: `Citation → title “${title}”` + (author ? `, author ${author}` : ""),
      };
    }
    const cleaned = stripCitationNoise(raw);
    return { kind: "citation-keywords", terms: cleaned, summary: `Citation keywords: ${cleaned}` };
  }

  const terms = raw.replace(URL_RE, " ").trim();
  return { kind: "keywords", terms, summary: `Keywords: ${terms}` };
}
