import test from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, randomBytes } from "node:crypto";
import { createEncryptedTokenProvider, DEMONSTRATION_SECRET } from "../src/encrypted-token-provider.js";

const secret = Buffer.alloc(32, 7).toString("base64url");
const provider = createEncryptedTokenProvider(secret);
const metadata = { redactions: [{ offset: 0, originalText: "synthetic secret" }] };

// Build authenticated adversarial payloads to exercise validation after decryption.
function authenticatedToken(plaintext: string): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(secret, "base64url"), nonce, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(JSON.stringify(["v1", "XXXX"]), "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v1", nonce.toString("base64url"), ciphertext.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

test("AC-07/09: AES-GCM token format, protected metadata, independent provider recovery", async () => {
  const token = await provider.createKey("XXXX", metadata);
  const parts = token.split(".");
  assert.equal(parts.length, 4);
  assert.equal(parts[0], "v1");
  assert.equal(Buffer.from(parts[1]!, "base64url").length, 12);
  assert.equal(Buffer.from(parts[3]!, "base64url").length, 16);
  assert.ok(!token.includes(secret));
  assert.ok(!Buffer.from(parts[2]!, "base64url").toString("utf8").includes("synthetic secret"));
  assert.deepEqual(await createEncryptedTokenProvider(secret).resolveKey("XXXX", token), metadata);
});

test("AC-09: encryption generates a fresh random nonce on every call, including no-ops", async () => {
  const nonces = new Set<string>();
  for (let index = 0; index < 64; index++) {
    nonces.add((await provider.createKey("", { redactions: [] })).split(".")[1]!);
  }
  assert.equal(nonces.size, 64);
});

for (const badSecret of ["", "secret", "A".repeat(42), "A".repeat(44), "!".repeat(43), `${secret}=`, `${secret}\n`, Buffer.alloc(31).toString("base64url"), Buffer.alloc(33).toString("base64url")]) {
  test(`AC-09: reject invalid configured secret of length ${badSecret.length}`, () => {
    assert.throws(() => createEncryptedTokenProvider(badSecret), { code: "INVALID_SECRET" });
  });
}

test("AC-09: fixed demonstration secret is a valid reproducible 32-byte key", async () => {
  assert.equal(Buffer.from(DEMONSTRATION_SECRET, "base64url").length, 32);
  const first = createEncryptedTokenProvider(DEMONSTRATION_SECRET);
  const second = createEncryptedTokenProvider(DEMONSTRATION_SECRET);
  const token = await first.createKey("XXXX", metadata);
  assert.deepEqual(await second.resolveKey("XXXX", token), metadata);
});

test("AC-08: reject wrong secrets and all document modifications with the same safe error", async () => {
  const document = "XXXX,\tpublic\r\n";
  const token = await provider.createKey(document, metadata);
  const expected = { code: "AUTHENTICATION_FAILED", message: "Recovery authentication failed." };
  for (const modified of ["XXXX;\tpublic\r\n", "XXXX, public\r\n", "XXXX,\tpublic\n", `${document} `, "XXXX,\tPublic\r\n", ""]) {
    await assert.rejects(provider.resolveKey(modified, token), expected);
  }
  await assert.rejects(createEncryptedTokenProvider(Buffer.alloc(32, 8).toString("base64url")).resolveKey(document, token), expected);
});

test("AC-08: nonce, ciphertext and authentication tag tampering all fail authentication", async () => {
  const token = await provider.createKey("XXXX", metadata);
  for (const index of [1, 2, 3]) {
    const parts = token.split(".");
    const bytes = Buffer.from(parts[index]!, "base64url");
    bytes[0] = bytes[0]! ^ 1;
    parts[index] = bytes.toString("base64url");
    await assert.rejects(provider.resolveKey("XXXX", parts.join(".")), { code: "AUTHENTICATION_FAILED" });
  }
});

test("AC-08: malformed, noncanonical and incompatible token envelopes are rejected", async () => {
  const token = await provider.createKey("XXXX", metadata);
  const parts = token.split(".");
  for (const malformed of ["", "v1", `${token}.extra`, token.replace("v1.", "v1.."),
    ["v1", "!", parts[2], parts[3]].join("."),
    ["v1", "AA", parts[2], parts[3]].join("."),
    ["v1", parts[1], "", parts[3]].join("."),
    ["v1", parts[1], "AB", parts[3]].join("."),
    ["v1", `${parts[1]}=`, parts[2], parts[3]].join("."),
    ["v1", parts[1], parts[2], "AA"].join("."), `${token}\n`,
  ]) {
    await assert.rejects(provider.resolveKey("XXXX", malformed), { code: "INVALID_RECOVERY_TOKEN" });
  }
  await assert.rejects(provider.resolveKey("XXXX", token.replace(/^v1/u, "v2")), { code: "UNSUPPORTED_TOKEN_VERSION" });
});

for (const plaintext of ["not JSON", "null", "[]", "{}", '{"redactions":null}', '{"redactions":[{"offset":0,"originalText":""}]}', '{"redactions":[{"offset":1,"originalText":"private"}]}']) {
  test(`AC-08: authenticated invalid metadata is rejected: ${plaintext}`, async () => {
    await assert.rejects(provider.resolveKey("XXXX", authenticatedToken(plaintext)), { code: "INVALID_RECOVERY_METADATA" });
  });
}

test("AC-08: provider does not encrypt invalid recovery entries", async () => {
  await assert.rejects(provider.createKey("XXXX", { redactions: [{ offset: -1, originalText: "secret" }] }), { code: "INVALID_RECOVERY_METADATA" });
});
