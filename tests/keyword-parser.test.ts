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
