import test from "node:test";
import assert from "node:assert/strict";
import { recoverDocument, validateRecoveryMetadata } from "../src/recovery-engine.js";

test("AC-07: reconstruct by offsets, preserving original markers and metadata", () => {
  const document = "XXXX 🙂 XXXX\nXXXXXXXX XXXX";
  const metadata = { redactions: [
    { offset: 8, originalText: "synthétique" },
    { offset: 13, originalText: "!" },
    { offset: 17, originalText: "?" },
  ] };
  const before = structuredClone(metadata);
  assert.equal(recoverDocument(document, metadata), "XXXX 🙂 synthétique\n!? XXXX");
  assert.deepEqual(metadata, before);
  assert.equal(recoverDocument("XXXX\n", { redactions: [] }), "XXXX\n");
});

const badMetadata: [string, unknown][] = [
  ["null", null], ["array", []], ["missing entries", {}], ["non-array entries", { redactions: {} }],
  ...[null, [], {}, { offset: -1, originalText: "s" }, { offset: 0.1, originalText: "s" },
    { offset: Number.NaN, originalText: "s" }, { offset: Infinity, originalText: "s" },
    { offset: Number.MAX_SAFE_INTEGER + 1, originalText: "s" },
    { offset: "0", originalText: "s" }, { offset: 0, originalText: "" },
    { offset: 0, originalText: null }, { offset: 0, originalText: 123 },
    { offset: 12, originalText: "s" }, { offset: 4, originalText: "s" },
  ].map((entry, index): [string, unknown] => [`invalid entry ${index}`, { redactions: [entry] }]),
  ["unordered", { redactions: [{ offset: 5, originalText: "s" }, { offset: 0, originalText: "s" }] }],
  ["duplicate", { redactions: [{ offset: 0, originalText: "s" }, { offset: 0, originalText: "s" }] }],
  ["overlapping", { redactions: [{ offset: 5, originalText: "s" }, { offset: 6, originalText: "s" }] }],
  ["valid entry before invalid", { redactions: [{ offset: 0, originalText: "private-content" }, { offset: 4, originalText: "s" }] }],
];
for (const [name, metadata] of badMetadata) {
  test(`AC-08: reject entire recovery for ${name}`, () => {
    assert.throws(() => validateRecoveryMetadata("XXXX XXXXX", metadata), { code: "INVALID_RECOVERY_METADATA" });
  });
}

test("AC-08: recovery engine validates even when used without service", () => {
  assert.throws(() => recoverDocument("XXXX", { redactions: [{ offset: 1, originalText: "private-content" }] }), {
    code: "INVALID_RECOVERY_METADATA",
    message: "Recovery metadata is invalid for the provided document.",
  });
});
