import test from "node:test";
import assert from "node:assert/strict";
import { parseKeywords } from "../src/keyword-parser.js";

test("AC-01: parse separators, all quote pairs, apostrophes, and quoted commas", () => {
  assert.deepEqual(parseKeywords(` hello,world  "Boston Red Sox" 'Pepperoni Pizza' “Cheese Pizza” ‘red, blue’ don't l’amour `), [
    { value: "hello", kind: "WORD" }, { value: "world", kind: "WORD" },
    { value: "Boston Red Sox", kind: "PHRASE" }, { value: "Pepperoni Pizza", kind: "PHRASE" },
    { value: "Cheese Pizza", kind: "PHRASE" }, { value: "red, blue", kind: "PHRASE" },
    { value: "don't", kind: "WORD" }, { value: "l’amour", kind: "WORD" },
  ]);
});

test("AC-01: normalize phrase whitespace, deduplicate casing, retain first occurrence", () => {
  assert.deepEqual(parseKeywords(`Beer beer BEER " red\t blue " “RED   BLUE” 'Beer'`), [
    { value: "Beer", kind: "WORD" }, { value: "red blue", kind: "PHRASE" },
  ]);
});

test("CR-02: ASCII duplicates preserve the first value and keyword kind", () => {
  assert.deepEqual(parseKeywords('"Beer" BEER beer HELLO Hello hello'), [
    { value: "Beer", kind: "PHRASE" }, { value: "HELLO", kind: "WORD" },
  ]);
});

test("CR-02: dotted capital I and i plus combining dot remain distinct in either order", () => {
  for (const values of [["\u0130", "i\u0307"], ["i\u0307", "\u0130"]]) {
    assert.deepEqual(parseKeywords(values.join(" ")), values.map((value) => ({ value, kind: "WORD" })));
    assert.deepEqual(parseKeywords(values.map((value) => `"${value}"`).join(" ")), values.map((value) => ({ value, kind: "PHRASE" })));
  }
});

test("CR-02: Greek sigma and final sigma are equivalent, preserving the first occurrence", () => {
  for (const values of [["Σ", "σ", "ς"], ["ς", "Σ", "σ"]]) {
    assert.deepEqual(parseKeywords(values.join(" ")), [{ value: values[0], kind: "WORD" }]);
  }
});

test("CR-02: normalized phrase whitespace uses Unicode case-insensitive deduplication", () => {
  assert.deepEqual(parseKeywords('" Σ\tblue " “ς\n  BLUE” \'σ blue\''), [
    { value: "Σ blue", kind: "PHRASE" },
  ]);
});

test("CR-02: comparisons match entire literal criteria, including regex metacharacters", () => {
  const values = ["a", "ab", "ba", "a.b", "axb", "a+b", "[x]", "x", "(x)", "x|y", "xy", "^$", ".*", "[", "(", "\\"];
  const input = values.flatMap((value) => [value, value.toUpperCase()]).join(" ");
  assert.deepEqual(parseKeywords(input), values.map((value) => ({ value, kind: "WORD" })));
});

for (const input of ["", " ,\t\r\n , ", `'' "" ‘ ’ “\t”`]) {
  test(`AC-01: empty criteria ${JSON.stringify(input)}`, () => {
    assert.deepEqual(parseKeywords(input), []);
  });
}

for (const input of [`'secret`, '"secret', "‘secret", "“secret”, 'unfinished", '"secret"suffix', "'secret''other'", '“secret"']) {
  test(`AC-01: reject malformed quoted input ${JSON.stringify(input)}`, () => {
    assert.throws(() => parseKeywords(input), { code: "INVALID_KEYWORD_INPUT" });
    try { parseKeywords(input); } catch (error) {
      assert.ok(error instanceof Error);
      assert.ok(!error.message.includes("secret"));
    }
  });
}
