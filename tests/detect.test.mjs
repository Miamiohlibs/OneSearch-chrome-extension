// Run: node tests/detect.test.mjs
import { analyze } from "../lib/detect.js";
import { buildSearchUrl } from "../lib/primo.js";

const cases = [
  // [input, expected kind, expected title (substring) or terms, expected author]
  ["Freakonomics", "keywords"],
  ["Toni Morrison", "keywords"],
  ["https://doi.org/10.1038/nature14539", "doi", "10.1038/nature14539"],
  ["LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521(7553), 436–444. https://doi.org/10.1038/nature14539", "doi", "10.1038/nature14539"],
  ["ISBN 978-0-06-073133-5", "isbn", "9780060731335"],
  ["0060731338", "isbn", "0060731338"],
  ["ISSN: 0028-0836", "issn", "0028-0836"],
  ["1234-5678", "keywords"], // bad checksum
  // APA book
  ["Levitt, S. D., & Dubner, S. J. (2005). Freakonomics: A rogue economist explores the hidden side of everything. William Morrow.", "citation", "Freakonomics: A rogue economist explores the hidden side of everything", "Levitt"],
  // APA article, no DOI
  ["Hart, S. (2019). Ahab's arithmetic; or, the mathematics of Moby-Dick. Journal of Humanistic Mathematics, 9(2), 4–30.", "citation", "Ahab's arithmetic", "Hart"],
  // MLA article
  ["Bernstein, Robin. “Dances with Things: Material Culture and the Performance of Race.” Social Text, vol. 27, no. 4, 2009, pp. 67–94.", "citation", "Dances with Things: Material Culture and the Performance of Race", "Bernstein"],
  // MLA book with middle initial
  ["Levitt, Steven D., and Stephen J. Dubner. Freakonomics: A Rogue Economist Explores the Hidden Side of Everything. William Morrow, 2005.", "citation", "Freakonomics", "Levitt"],
  // Chicago bibliography book
  ["Morrison, Toni. Beloved. New York: Knopf, 1987.", "citation", "Beloved", "Morrison"],
  // Chicago article
  ["Smith, John. \"The History of Ohio Canals.\" Ohio History Journal 45, no. 2 (1998): 112-130.", "citation", "The History of Ohio Canals", "Smith"],
  // APA with n.d.
  ["Miami University Libraries. (n.d.). Special collections and university archives. Retrieved from https://www.lib.miamioh.edu/", "citation", "Special collections and university archives"],
  // IEEE book
  ["[1] J. Smith, Everyday Memory and Learning. Chicago, IL, USA: Academic Press, 2023.", "citation", "Everyday Memory and Learning", "Smith"],
  // IEEE journal article
  ["[2] H. Frank, \"Wolves, Dogs, Rearing and Reinforcement,\" Behav. Genet., vol. 41, no. 6, pp. 830–839, 2011.", "citation", "Wolves, Dogs, Rearing and Reinforcement", "Frank"],
  // IEEE book with hyphenated initials and edition
  ["[4] W.-K. Chen, Linear Networks and Systems, 2nd ed. Belmont, CA, USA: Wadsworth, 1993.", "citation", "Linear Networks and Systems", "Chen"],
  // IEEE book, three authors with "and"
  ["[5] B. Klaus, P. Horn, and R. van der Berg, Robot Vision. Cambridge, MA, USA: MIT Press, 1986.", "citation", "Robot Vision", "Klaus"],
  // IEEE conference paper, et al., no reference number
  ["S. Zhang et al., \"Deep residual learning for image recognition,\" in Proc. IEEE Conf. Comput. Vis. Pattern Recognit., 2016, pp. 770–778.", "citation", "Deep residual learning for image recognition", "Zhang"],
  // IEEE in-text citation numbers can't be searched
  ["[1]", "empty"],
  ["[2], [5]–[7]", "empty"],
  // Vancouver / NLM journal article
  ["Halpern SD, Ubel PA, Caplan AL. Solid-organ transplantation in HIV-infected patients. N Engl J Med. 2002 Jul 25;347(4):284-7.", "citation", "Solid-organ transplantation in HIV-infected patients", "Halpern"],
  // Vancouver, numbered, et al.
  ["1. Rose ME, Huerbin MB, Melick J, Marion DW, Palmer AM, Schiding JK, et al. Regulation of interstitial excitatory amino acid concentrations after cortical contusion injury. Brain Res. 2002;935(1-2):40-6.", "citation", "Regulation of interstitial excitatory amino acid concentrations", "Rose"],
  // Vancouver book, single author with one initial
  ["Smith J. Everyday memory and learning. 2nd ed. Chicago (IL): Academic Press; 2023.", "citation", "Everyday memory and learning", "Smith"],
  // CSE name-year
  ["Smith J, Jones KL. 2011. Wolf behavior in managed populations. J Mammal. 92(3):34–56.", "citation", "Wolf behavior in managed populations", "Smith"],
  // CSE name-year with a surname particle
  ["van der Berg R, Okafor CN. 2019a. Seed dispersal by frugivorous birds. Ecology. 100(4):e02654.", "citation", "Seed dispersal by frugivorous birds", "van der Berg"],
  // A plain sentence should stay keywords
  ["climate change adaptation in coastal cities", "keywords"],
];

let fail = 0;
for (const [input, kind, expect, author] of cases) {
  const r = analyze(input);
  const title = r.clauses?.find((c) => c.field === "title")?.value;
  const auth = r.clauses?.find((c) => c.field === "author")?.value;
  const got = title || r.terms;
  const ok = r.kind === kind && (!expect || (got || "").includes(expect)) && (!author || auth === author);
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${r.kind.padEnd(17)} ${r.summary}`);
  if (!ok) console.log(`      expected kind=${kind} title/terms~"${expect}" author=${author}  | input: ${input}`);
}

// URL builder spot checks
const u1 = buildSearchUrl({ terms: "Freakonomics, a rogue economist" });
const u2 = buildSearchUrl({ clauses: [{ field: "title", value: "freakonomics" }, { field: "author", value: "levitt" }], scopeId: "LibraryCatalog", onlineOnly: true });
console.log("\n" + u1 + "\n" + u2);
const p2 = new URL(u2).searchParams;
const urlOk = p2.get("query") === "title,contains,freakonomics,AND;creator,contains,levitt" && p2.get("mode") === "advanced" && p2.get("tab") === "LibraryCatalog" && p2.getAll("facet").length === 1 && new URL(u1).searchParams.get("query") === "Freakonomics a rogue economist";
console.log(urlOk ? "PASS  url builder" : "FAIL  url builder");
if (!urlOk) fail++;

console.log(`\n${cases.length + 1 - fail}/${cases.length + 1} passed`);
process.exit(fail ? 1 : 0);
