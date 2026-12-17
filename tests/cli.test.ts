import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demoDocument, demoKeywords, demoRedacted, runCli } from "./cli-fixture.js";

test("CR-02: independent CLI processes redact both distinct Unicode criteria and recover exactly", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-unicode-dedup-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const input = join(directory, "original.txt");
  const redacted = join(directory, "redacted.txt");
  const keyFile = join(directory, "key.txt");
  const document = "\u0130 i\u0307\nΣ ς\nXXXX\n";
  await writeFile(input, document);

  for (const keywords of ["\u0130 i\u0307 σ", "i\u0307 \u0130 σ", '"\u0130" "i\u0307" σ', '"i\u0307" "\u0130" σ']) {
    const first = runCli(["redact", "--input", input, "--keywords", keywords]);
    assert.equal(first.status, 0);
    assert.equal(first.stderr, "");
    const result = JSON.parse(first.stdout) as { document: string; recoveryKey: string; status: string };
    assert.equal(result.status, "REDACTED");
    assert.equal(result.document, "XXXX XXXX\nXXXX XXXX\nXXXX\n");
    await writeFile(redacted, result.document);
    await writeFile(keyFile, result.recoveryKey);
    const second = runCli(["unredact", "--input", redacted, "--key-file", keyFile]);
    assert.equal(second.status, 0);
    assert.equal(second.stderr, "");
    assert.deepEqual(JSON.parse(second.stdout), { document });
  }
});

test("AC-07/10/11: independent CLI processes recover exact UTF-8 file bytes", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-e2e-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const original = join(directory, "original.txt");
  const redacted = join(directory, "redacted.txt");
  const keyFile = join(directory, "key.txt");
  const recovered = join(directory, "recovered.txt");
  await writeFile(original, demoDocument);
  const first = runCli(["redact", "--input", original, "--keywords", demoKeywords]);
  assert.equal(first.error, undefined);
  assert.equal(first.status, 0);
  assert.equal(first.stderr, "");
  const result = JSON.parse(first.stdout) as { document: string; recoveryKey: string; status: string };
  assert.equal(result.document, demoRedacted);
  assert.equal(result.status, "REDACTED");
  await writeFile(redacted, result.document);
  await writeFile(keyFile, `${result.recoveryKey}\n`);
  const second = runCli(["unredact", "--input", redacted, "--key-file", keyFile]);
  assert.equal(second.status, 0);
  assert.equal(second.stderr, "");
  const restored = JSON.parse(second.stdout) as { document: string };
  assert.deepEqual(Object.keys(restored), ["document"]);
  await writeFile(recovered, restored.document);
  assert.deepEqual(await readFile(recovered), await readFile(original));

  await writeFile(redacted, `${result.document} `);
  const tampered = runCli(["unredact", "--input", redacted, "--key-file", keyFile]);
  assert.equal(tampered.status, 1);
  assert.equal(tampered.stdout, "");
  assert.equal(JSON.parse(tampered.stderr).error.code, "AUTHENTICATION_FAILED");
  assert.ok(!tampered.stderr.includes(result.recoveryKey));

  await writeFile(redacted, result.document);
  const wrongSecret = runCli(["unredact", "--input", redacted, "--key-file", keyFile], Buffer.alloc(32, 1).toString("base64url"));
  assert.equal(wrongSecret.status, 1);
  assert.equal(wrongSecret.stdout, "");
  assert.equal(JSON.parse(wrongSecret.stderr).error.code, "AUTHENTICATION_FAILED");

  await writeFile(keyFile, "malformed-sensitive-token");
  const badToken = runCli(["unredact", "--input", redacted, "--key-file", keyFile]);
  assert.equal(badToken.status, 1);
  assert.equal(badToken.stdout, "");
  assert.equal(JSON.parse(badToken.stderr).error.code, "INVALID_RECOVERY_TOKEN");
  assert.ok(!badToken.stderr.includes("malformed-sensitive-token"));
});

test("AC-09/10: fallback demonstration warning goes to stderr and works across executions", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-demo-secret-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const input = join(directory, "input.txt");
  const keyFile = join(directory, "key.txt");
  await writeFile(input, "secret\nXXXX");
  const first = runCli(["redact", "--input", input, "--keywords", "secret"], null);
  assert.equal(first.status, 0);
  assert.match(first.stderr, /Warning:.*demonstration secret/u);
  const result = JSON.parse(first.stdout);
  await writeFile(input, result.document);
  await writeFile(keyFile, result.recoveryKey);
  const second = runCli(["unredact", "--input", input, "--key-file", keyFile], null);
  assert.equal(second.status, 0);
  assert.match(second.stderr, /Warning:.*demonstration secret/u);
  assert.deepEqual(JSON.parse(second.stdout), { document: "secret\nXXXX" });
});

for (const args of [[], ["other"], ["redact"], ["unredact"],
  ["redact", "--input", "file"], ["redact", "--input", "file", "--keywords"],
  ["redact", "--input", "file", "--keywords", "sensitive", "--extra", "sensitive"],
  ["unredact", "--input", "file", "--keywords", "sensitive"],
  ["redact", "--input", "file", "--input", "other", "--keywords", "sensitive"],
  ["unredact", "--input", "file", "--key-file", ""],
  ["redact", "--input", "", "--keywords", "sensitive"],
  ["redact", "--input", "file", "--keywords", "sensitive", "positional"],
]) {
  test(`AC-10: invalid CLI arguments return exit 2 (${JSON.stringify(args)})`, () => {
    const result = runCli(args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.equal(JSON.parse(result.stderr).error.code, "INVALID_ARGUMENTS");
    assert.ok(!result.stderr.includes("sensitive"));
  });
}

test("AC-09/10: invalid explicit secret is an operation failure without fallback or disclosure", () => {
  const result = runCli(["redact", "--input", "file", "--keywords", "secret"], "invalid-private-secret");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(JSON.parse(result.stderr).error.code, "INVALID_SECRET");
  assert.ok(!result.stderr.includes("Warning"));
  assert.ok(!result.stderr.includes("invalid-private-secret"));
});

test("AC-10: file errors do not disclose input paths or native error details", () => {
  const result = runCli(["redact", "--input", "/nonexistent/private-file-name", "--keywords", "private-criterion"]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.ok(JSON.parse(result.stderr).error.message);
  assert.ok(!result.stderr.includes("private"));
  assert.ok(!result.stderr.includes("ENOENT"));
});

test("AC-01/06/10: CLI accepts empty keywords, and malformed phrases fail without output", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-empty-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const input = join(directory, "empty.txt");
  await writeFile(input, "");
  const first = runCli(["redact", "--input", input, "--keywords", ""]);
  assert.equal(first.status, 0);
  assert.equal(JSON.parse(first.stdout).status, "EMPTY_DOCUMENT");
  const malformed = runCli(["redact", "--input", input, "--keywords", '"private-criterion']);
  assert.equal(malformed.status, 1);
  assert.equal(malformed.stdout, "");
  assert.equal(JSON.parse(malformed.stderr).error.code, "INVALID_KEYWORD_INPUT");
  assert.ok(!malformed.stderr.includes("private-criterion"));
});
