import test from "node:test";
import assert from "node:assert/strict";
import { createDocumentService } from "../src/document-service.js";
import { createEncryptedTokenProvider } from "../src/encrypted-token-provider.js";
import type { RecoveryMetadata } from "../src/domain.js";

const service = createDocumentService(createEncryptedTokenProvider(Buffer.alloc(32, 4).toString("base64url")));

test("AC-05/07: full Unicode, multiline and existing-marker round trip", async () => {
  const document = "\ufeffXXXX, 🙂秘密!\r\nBEERhouse\tBoston\nRed Sox\r\n untouched XXXX.\n";
  const result = await service.redact(document, '密 beer "boston red sox"');
  assert.equal(result.status, "REDACTED");
  assert.equal(result.document, "\ufeffXXXX, 🙂XXXX!\r\nXXXX\tXXXX\r\n untouched XXXX.\n");
  assert.equal(await service.unredact(result.document, result.recoveryKey), document);
});

for (const [document, criteria, status] of [
  ["", "", "EMPTY_DOCUMENT"], ["", "alpha", "EMPTY_DOCUMENT"],
  ["public\n", " , '' ", "EMPTY_KEYWORDS"], ["public\n", "secret", "NO_MATCHES"],
] as const) {
  test(`AC-06/07: ${status} is a successful recoverable operation (${JSON.stringify(criteria)})`, async () => {
    const result = await service.redact(document, criteria);
    assert.equal(result.status, status);
    assert.equal(result.document, document);
    assert.equal(typeof result.recoveryKey, "string");
    assert.ok(result.recoveryKey.startsWith("v1."));
    assert.equal(await service.unredact(result.document, result.recoveryKey), document);
    await assert.rejects(service.unredact(`${document} `, result.recoveryKey), { code: "AUTHENTICATION_FAILED" });
  });
}

test("AC-01/06: malformed keyword input has precedence even for an empty document", async () => {
  await assert.rejects(service.redact("", '"secret'), { code: "INVALID_KEYWORD_INPUT" });
});

test("AC-07: sequential redactions are independent and reversed in order", async () => {
  const original = "XXXX alpha beta\nGamma🙂";
  const first = await service.redact(original, "alpha");
  const second = await service.redact(first.document, "beta xx");
  const third = await service.redact(second.document, "gamma");
  assert.notEqual(first.recoveryKey, second.recoveryKey);
  assert.equal(await service.unredact(third.document, third.recoveryKey), second.document);
  const restoredSecond = await service.unredact(third.document, third.recoveryKey);
  const restoredFirst = await service.unredact(restoredSecond, second.recoveryKey);
  assert.equal(restoredFirst, first.document);
  assert.equal(await service.unredact(restoredFirst, first.recoveryKey), original);
  await assert.rejects(service.unredact(third.document, first.recoveryKey), { code: "AUTHENTICATION_FAILED" });
});

test("AC-06: injected provider receives only reconstruction metadata, including no-ops", async () => {
  const calls: { document: string; metadata: RecoveryMetadata }[] = [];
  const injected = createDocumentService({
    async createKey(document, metadata) { calls.push({ document, metadata }); return "opaque"; },
    async resolveKey() { return { redactions: [] }; },
  });
  assert.deepEqual(await injected.redact("Alpha", "alpha"), { document: "XXXX", recoveryKey: "opaque", status: "REDACTED" });
  await injected.redact("", "");
  assert.deepEqual(calls, [
    { document: "XXXX", metadata: { redactions: [{ offset: 0, originalText: "Alpha" }] } },
    { document: "", metadata: { redactions: [] } },
  ]);
});

test("AC-08: service validates metadata from any provider before reconstruction", async () => {
  const injected = createDocumentService({
    async createKey() { return "opaque"; },
    async resolveKey() { return { redactions: [{ offset: 0, originalText: "private" }, { offset: 99, originalText: "private" }] }; },
  });
  await assert.rejects(injected.unredact("XXXX", "opaque"), { code: "INVALID_RECOVERY_METADATA" });
});

test("AC-05/07: varied synthetic documents retain every original code unit", async () => {
  const pieces = ["alpha", "🙂", "𐐀", "!", "\r\n", "\t", "XXXX", "雪", "123", "é", "e\u0301", " "];
  // Deterministic input variety with no dependency on random generation.
  for (let index = 0; index < 48; index++) {
    const document = Array.from({ length: 24 }, (_, position) => pieces[(position * 7 + index) % pieces.length]!).join("");
    const result = await service.redact(document, 'alpha 雪 12 𐐨 "XXXX 雪"');
    assert.equal(await service.unredact(result.document, result.recoveryKey), document);
  }
});
