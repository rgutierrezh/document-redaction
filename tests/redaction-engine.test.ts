import test from "node:test";
import assert from "node:assert/strict";
import { parseKeywords } from "../src/keyword-parser.js";
import { buildRedactedDocument, detectMatches, expandMatch, mergeOverlaps, redactDocument } from "../src/redaction-engine.js";
import type { Match } from "../src/domain.js";

const redact = (document: string, input: string) => redactDocument(document, parseKeywords(input));

test("AC-02: whole-word containment, casing, classification, punctuation", () => {
  const result = redact("Beer, BEER! beerhouse (rootbeer)\tbeers.", "beer");
  assert.equal(result.document, "XXXX, XXXX! XXXX (XXXX)\tXXXX.");
  assert.deepEqual(result.regions.map((r) => r.matches[0]!.kind), ["EXACT", "EXACT", "CONTAINS", "CONTAINS", "CONTAINS"]);
});

test("AC-02: regular expression metacharacters are literal", () => {
  const tokens = ["a.b", "a+b", "a*b", "a?b", "a^b", "a$b", "a|b", "[ab]", "(ab)", "{ab}", "a\\b"];
  for (const token of tokens) {
    const result = redact(`${token}; untouched`, token);
    assert.equal(result.document, "XXXX; untouched", token);
  }
  assert.equal(redact("axb aab ab", "a.b").document, "axb aab ab");
});

test("AC-03: contiguous phrase, variable whitespace and outer word expansion", () => {
  const result = redact("(superBoston\tRED\nSoxes), Boston Red Sox. Boston redder Sox", '"Boston Red Sox"');
  assert.equal(result.document, "(XXXX), XXXX. Boston redder Sox");
  assert.deepEqual(result.regions.map((r) => r.matches[0]!.kind), ["CONTAINS", "EXACT"]);
});

test("AC-03: phrase commas are literal and external punctuation survives", () => {
  assert.equal(redact("[RED,\nblue]! red blue", '“red, blue”').document, "[XXXX]! red blue");
});

test("AC-04: detect every overlapping occurrence against original coordinates", () => {
  const document = "ababa";
  const matches = detectMatches(document, parseKeywords("aba"));
  assert.deepEqual(matches.map(({ start, end }) => [start, end]), [[0, 3], [2, 5]]);
  const result = redact(document, "aba");
  assert.equal(result.document, "XXXX");
  assert.equal(result.regions[0]!.matches.length, 2);
});

test("AC-04: merge transitive overlaps and retain all keyword metadata", () => {
  const document = "alpha beta gamma delta";
  const result = redact(document, '"alpha beta" "beta gamma" "gamma delta" beta');
  assert.equal(result.document, "XXXX");
  assert.equal(result.regions.length, 1);
  assert.deepEqual(result.regions[0]!.matches.map((m) => m.keyword.value).sort(), ["alpha beta", "beta", "beta gamma", "gamma delta"]);
  assert.equal(result.metadata.redactions[0]!.originalText, document);
  assert.equal(redact(document, 'beta "gamma delta" "beta gamma" "alpha beta"').document, result.document);
});

test("AC-04: adjacent regions remain separate", () => {
  const result = redact("!?", "! ?");
  assert.equal(result.document, "XXXXXXXX");
  assert.deepEqual(result.metadata.redactions, [{ offset: 0, originalText: "!" }, { offset: 4, originalText: "?" }]);
  assert.equal(result.regions.length, 2);
});

test("AC-04: interval sort-and-merge is nonmutating and covers nested regions", () => {
  const match = (start: number, end: number): Match => ({ start, end, keyword: { value: "x", kind: "WORD" }, kind: "EXACT" });
  const matches = [match(5, 8), match(0, 4), match(2, 6), match(1, 2), match(8, 9)];
  const before = structuredClone(matches);
  assert.deepEqual(mergeOverlaps(matches).map(({ start, end, matches: found }) => [start, end, found.length]), [[0, 8, 4], [8, 9, 1]]);
  assert.deepEqual(matches, before);
  assert.deepEqual(mergeOverlaps([]), []);
});

test("AC-05: Unicode letters/numbers and astral code points use UTF-16 offsets", () => {
  const document = "🙂 𐐀alpha𐐨, café１２!\r\n保持\tfin\n";
  const result = redact(document, "alpha １２ 保");
  assert.equal(result.document, "🙂 XXXX, XXXX!\r\nXXXX\tfin\n");
  assert.equal(result.metadata.redactions[0]!.offset, 3);
  assert.equal(result.metadata.redactions[0]!.originalText, "𐐀alpha𐐨");
  const astral = detectMatches("𐐀𐐨", parseKeywords("𐐀"));
  assert.deepEqual(astral.map(({ start, end }) => [start, end]), [[0, 2], [2, 4]]);
  assert.equal(redact("𐐀𐐨", "𐐀").document, "XXXX");
});

test("AC-02/05: Unicode case folding preserves original offsets", () => {
  assert.equal(redact("Kelvin ſoup", "kelvin soup").document, "XXXX XXXX");
});

test("AC-05: preserve existing markers unless explicitly matched", () => {
  assert.equal(redact("XXXX secret XXXX", "secret").document, "XXXX XXXX XXXX");
  const result = redact("XXXX secret XXXX", "xx");
  assert.equal(result.document, "XXXX secret XXXX");
  assert.deepEqual(result.metadata.redactions, [{ offset: 0, originalText: "XXXX" }, { offset: 12, originalText: "XXXX" }]);
});

test("AC-05: construction stores redacted offsets as text lengths change", () => {
  const result = redact("x alpha; beta! z", "alpha beta");
  assert.deepEqual(result.metadata.redactions, [{ offset: 2, originalText: "alpha" }, { offset: 8, originalText: "beta" }]);
  assert.equal(result.document, "x XXXX; XXXX! z");
  assert.deepEqual(buildRedactedDocument("unchanged\n", []), { document: "unchanged\n", metadata: { redactions: [] } });
});

test("AC-02/03: expansion classifies whether either boundary changes", () => {
  const keyword = { value: "alpha", kind: "WORD" as const };
  assert.deepEqual(expandMatch("xalpha!", { start: 1, end: 6, keyword }), { start: 0, end: 6, keyword, kind: "CONTAINS" });
  assert.deepEqual(expandMatch("alpha9!", { start: 0, end: 5, keyword }), { start: 0, end: 6, keyword, kind: "CONTAINS" });
  assert.deepEqual(expandMatch("(alpha)", { start: 1, end: 6, keyword }), { start: 1, end: 6, keyword, kind: "EXACT" });
});
