import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demoDocument, demoKeywords, demoRedacted, runCli } from "./cli-fixture.js";

test("AC-10: inline redaction and recovery display human-readable results by default", () => {
  const first = runCli(["redact", "--text", "I like beer and rootbeer.", "--keywords", "beer"]);
  assert.equal(first.status, 0);
  assert.equal(first.stderr, "");
  const key = /^Recovery key: (.+)$/mu.exec(first.stdout)?.[1];
  assert.ok(key);
  assert.ok(key.startsWith("v1."));
  assert.equal(first.stdout, `Redacted document:\nI like XXXX and XXXX.\n\nRecovery key: ${key}\nStatus: REDACTED\n`);
  const second = runCli(["unredact", "--text", "I like XXXX and XXXX.", "--key", key]);
  assert.equal(second.status, 0);
  assert.equal(second.stderr, "");
  assert.equal(second.stdout, "I like beer and rootbeer.");
});

test("AC-07/10: human-mode file roundtrip writes exact content and keys without JSON extraction", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-direct-files-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const input = join(directory, "original.txt");
  const redacted = join(directory, "new", "redacted.txt");
  const keyFile = join(directory, "keys", "key.txt");
  const recovered = join(directory, "recovered", "original.txt");
  const original = "\ufeffXXXX 🙂\r\nBEER\trootbeer.\r\n\r\n";
  const expected = "\ufeffXXXX 🙂\r\nXXXX\tXXXX.\r\n\r\n";
  await writeFile(input, original);
  const first = runCli(["redact", "--input", input, "--keywords", "beer", "--output", redacted, "--key-output", keyFile]);
  assert.equal(first.status, 0);
  assert.equal(first.stderr, "");
  assert.equal(await readFile(redacted, "utf8"), expected);
  const key = await readFile(keyFile, "utf8");
  assert.ok(key.startsWith("v1."));
  assert.ok(!key.endsWith("\n"));
  assert.ok(first.stdout.includes(`Recovery key: ${key}\nStatus: REDACTED\n`));
  assert.ok(first.stdout.startsWith(`Redacted document:\n${expected}\n`));
  const second = runCli(["unredact", "--input", redacted, "--key-file", keyFile, "--output", recovered]);
  assert.equal(second.status, 0);
  assert.equal(second.stderr, "");
  assert.equal(second.stdout, original);
  assert.deepEqual(await readFile(recovered), await readFile(input));
  if (process.platform !== "win32") {
    assert.equal((await stat(keyFile)).mode & 0o777, 0o600);
    assert.equal((await stat(recovered)).mode & 0o777, 0o600);
  }
});

test("AC-10: --json retains exact result shapes and supports document/key outputs", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-json-outputs-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, "document.txt");
  const keyFile = join(directory, "key.txt");
  const first = runCli(["redact", "--json", "--text", "beer\t🙂", "--keywords", "beer", "--output", output, "--key-output", keyFile]);
  assert.equal(first.status, 0);
  const result = JSON.parse(first.stdout) as { document: string; recoveryKey: string; status: string };
  assert.deepEqual(Object.keys(result).sort(), ["document", "recoveryKey", "status"]);
  assert.equal(result.document, "XXXX\t🙂");
  assert.equal(result.status, "REDACTED");
  assert.equal(first.stdout, `${JSON.stringify(result)}\n`);
  assert.equal(await readFile(output, "utf8"), result.document);
  assert.equal(await readFile(keyFile, "utf8"), result.recoveryKey);
  const second = runCli(["unredact", "--json", "--text", result.document, "--key", result.recoveryKey, "--output", output]);
  assert.equal(second.status, 0);
  assert.equal(second.stdout, `${JSON.stringify({ document: "beer\t🙂" })}\n`);
  assert.equal(await readFile(output, "utf8"), "beer\t🙂");
});

test("AC-10: file and inline document/key inputs can be combined independently", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-mixed-inputs-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const input = join(directory, "redacted.txt");
  const keyFile = join(directory, "key.txt");
  const first = runCli(["redact", "--json", "--text", "secret\n", "--keywords", "secret"]);
  assert.equal(first.status, 0);
  const result = JSON.parse(first.stdout) as { document: string; recoveryKey: string };
  await writeFile(input, result.document);
  await writeFile(keyFile, `${result.recoveryKey}\n`);
  for (const documentArgs of [["--input", input], ["--text", result.document]]) {
    for (const keyArgs of [["--key-file", keyFile], ["--key", result.recoveryKey]]) {
      const recovered = runCli(["unredact", ...documentArgs, ...keyArgs]);
      assert.equal(recovered.status, 0);
      assert.equal(recovered.stdout, "secret\n");
    }
  }
});

for (const [document, criteria, status] of [["", "", "EMPTY_DOCUMENT"], ["public", "", "EMPTY_KEYWORDS"], ["public", "secret", "NO_MATCHES"]]) {
  test(`AC-06/10: inline ${status} retains its human status and an independent recovery key`, () => {
    const first = runCli(["redact", "--text", document!, "--keywords", criteria!]);
    assert.equal(first.status, 0);
    assert.ok(first.stdout.endsWith(`Status: ${status}\n`));
    const key = /^Recovery key: (.+)$/mu.exec(first.stdout)?.[1];
    assert.ok(key);
    const second = runCli(["unredact", "--text", document!, "--key", key]);
    assert.equal(second.status, 0);
    assert.equal(second.stdout, document);
  });
}

for (const mode of ["human", "json"]) {
  test(`AC-08/10: failed authentication leaves --output untouched in ${mode} mode`, async (context) => {
    const directory = await mkdtemp(join(tmpdir(), "redaction-failed-output-"));
    context.after(() => rm(directory, { recursive: true, force: true }));
    const output = join(directory, "recovered.txt");
    await writeFile(output, "existing file\n");
    const first = runCli(["redact", "--json", "--text", "private-content", "--keywords", "private"]);
    assert.equal(first.status, 0);
    const result = JSON.parse(first.stdout) as { document: string; recoveryKey: string };
    const flags = mode === "json" ? ["--json"] : [];
    const second = runCli(["unredact", ...flags, "--text", `${result.document} `, "--key", result.recoveryKey, "--output", output]);
    assert.equal(second.status, 1);
    assert.equal(second.stdout, "");
    assert.equal(JSON.parse(second.stderr).error.code, "AUTHENTICATION_FAILED");
    assert.ok(!second.stderr.includes(result.recoveryKey));
    assert.ok(!second.stderr.includes("private-content"));
    assert.equal(await readFile(output, "utf8"), "existing file\n");
  });
}

test("AC-01/10: malformed keywords do not modify either output file", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-invalid-output-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, "document.txt");
  const keyOutput = join(directory, "key.txt");
  await writeFile(output, "existing document");
  await writeFile(keyOutput, "existing key");
  const result = runCli(["redact", "--text", "private-content", "--keywords", '"private', "--output", output, "--key-output", keyOutput]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(JSON.parse(result.stderr).error.code, "INVALID_KEYWORD_INPUT");
  assert.equal(await readFile(output, "utf8"), "existing document");
  assert.equal(await readFile(keyOutput, "utf8"), "existing key");
});

test("AC-10: output write failures produce a safe error and no successful stdout", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-output-error-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const result = runCli(["redact", "--text", "private-content", "--keywords", "private", "--output", directory]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.ok(JSON.parse(result.stderr).error.message);
  assert.ok(!result.stderr.includes("private-content"));
  assert.ok(!result.stderr.includes(directory));
});

test("AC-10: --key-output works without --output", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-key-only-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const keyFile = join(directory, "key.txt");
  const result = runCli(["redact", "--text", "beer", "--keywords", "beer", "--key-output", keyFile]);
  assert.equal(result.status, 0);
  const key = await readFile(keyFile, "utf8");
  assert.ok(result.stdout.includes(`Recovery key: ${key}\n`));
  assert.equal(runCli(["unredact", "--text", "XXXX", "--key-file", keyFile]).stdout, "beer");
});

for (const args of [
  ["redact", "--text", "private-text", "--input", "file", "--keywords", "beer"],
  ["redact", "--text", "", "--input", "file", "--keywords", "beer"],
  ["unredact", "--text", "private-text", "--key", "private-token", "--key-file", "file"],
  ["unredact", "--text", "private-text", "--input", "file", "--key", "private-token"],
  ["unredact", "--text", "private-text"],
  ["unredact", "--text", "private-text", "--key", ""],
  ["redact", "--text", "private-text", "--keywords", "beer", "--key", "private-token"],
  ["redact", "--text", "private-text", "--keywords", "beer", "--key-file", "file"],
  ["unredact", "--text", "private-text", "--key", "private-token", "--key-output", "file"],
  ["unredact", "--text", "private-text", "--key", "private-token", "--keywords", "beer"],
  ["redact", "--text", "private-text", "--text", "other", "--keywords", "beer"],
  ["redact", "--text", "private-text", "--keywords", "beer", "--json", "--json"],
  ["redact", "--text", "private-text", "--keywords", "beer", "--output", ""],
  ["redact", "--text", "private-text", "--keywords", "beer", "--key-output", ""],
  ["redact", "--text", "private-text", "--keywords", "beer", "--output", "same.txt", "--key-output", "./same.txt"],
]) {
  test(`AC-10: reject conflicting or invalid inline/output options (${JSON.stringify(args)})`, () => {
    const result = runCli(args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.equal(JSON.parse(result.stderr).error.code, "INVALID_ARGUMENTS");
    assert.ok(!result.stderr.includes("private-text"));
    assert.ok(!result.stderr.includes("private-token"));
  });
}

test("CR-02: independent CLI processes redact both distinct Unicode criteria and recover exactly", async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "redaction-unicode-dedup-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const input = join(directory, "original.txt");
  const redacted = join(directory, "redacted.txt");
  const keyFile = join(directory, "key.txt");
  const document = "\u0130 i\u0307\nΣ ς\nXXXX\n";
  await writeFile(input, document);

  for (const keywords of ["\u0130 i\u0307 σ", "i\u0307 \u0130 σ", '"\u0130" "i\u0307" σ', '"i\u0307" "\u0130" σ']) {
    const first = runCli(["redact", "--json", "--input", input, "--keywords", keywords]);
    assert.equal(first.status, 0);
    assert.equal(first.stderr, "");
    const result = JSON.parse(first.stdout) as { document: string; recoveryKey: string; status: string };
    assert.equal(result.status, "REDACTED");
    assert.equal(result.document, "XXXX XXXX\nXXXX XXXX\nXXXX\n");
    await writeFile(redacted, result.document);
    await writeFile(keyFile, result.recoveryKey);
    const second = runCli(["unredact", "--json", "--input", redacted, "--key-file", keyFile]);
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
  const first = runCli(["redact", "--json", "--input", original, "--keywords", demoKeywords]);
  assert.equal(first.error, undefined);
  assert.equal(first.status, 0);
  assert.equal(first.stderr, "");
  const result = JSON.parse(first.stdout) as { document: string; recoveryKey: string; status: string };
  assert.equal(result.document, demoRedacted);
  assert.equal(result.status, "REDACTED");
  await writeFile(redacted, result.document);
  await writeFile(keyFile, `${result.recoveryKey}\n`);
  const second = runCli(["unredact", "--json", "--input", redacted, "--key-file", keyFile]);
  assert.equal(second.status, 0);
  assert.equal(second.stderr, "");
  const restored = JSON.parse(second.stdout) as { document: string };
  assert.deepEqual(Object.keys(restored), ["document"]);
  await writeFile(recovered, restored.document);
  assert.deepEqual(await readFile(recovered), await readFile(original));

  await writeFile(redacted, `${result.document} `);
  const tampered = runCli(["unredact", "--json", "--input", redacted, "--key-file", keyFile]);
  assert.equal(tampered.status, 1);
  assert.equal(tampered.stdout, "");
  assert.equal(JSON.parse(tampered.stderr).error.code, "AUTHENTICATION_FAILED");
  assert.ok(!tampered.stderr.includes(result.recoveryKey));

  await writeFile(redacted, result.document);
  const wrongSecret = runCli(["unredact", "--json", "--input", redacted, "--key-file", keyFile], Buffer.alloc(32, 1).toString("base64url"));
  assert.equal(wrongSecret.status, 1);
  assert.equal(wrongSecret.stdout, "");
  assert.equal(JSON.parse(wrongSecret.stderr).error.code, "AUTHENTICATION_FAILED");

  await writeFile(keyFile, "malformed-sensitive-token");
  const badToken = runCli(["unredact", "--json", "--input", redacted, "--key-file", keyFile]);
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
  const first = runCli(["redact", "--json", "--input", input, "--keywords", "secret"], null);
  assert.equal(first.status, 0);
  assert.match(first.stderr, /Warning:.*demonstration secret/u);
  const result = JSON.parse(first.stdout);
  await writeFile(input, result.document);
  await writeFile(keyFile, result.recoveryKey);
  const second = runCli(["unredact", "--json", "--input", input, "--key-file", keyFile], null);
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
  const result = runCli(["redact", "--json", "--input", "file", "--keywords", "secret"], "invalid-private-secret");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(JSON.parse(result.stderr).error.code, "INVALID_SECRET");
  assert.ok(!result.stderr.includes("Warning"));
  assert.ok(!result.stderr.includes("invalid-private-secret"));
});

test("AC-10: file errors do not disclose input paths or native error details", () => {
  const result = runCli(["redact", "--json", "--input", "/nonexistent/private-file-name", "--keywords", "private-criterion"]);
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
  const first = runCli(["redact", "--json", "--input", input, "--keywords", ""]);
  assert.equal(first.status, 0);
  assert.equal(JSON.parse(first.stdout).status, "EMPTY_DOCUMENT");
  const malformed = runCli(["redact", "--json", "--input", input, "--keywords", '"private-criterion']);
  assert.equal(malformed.status, 1);
  assert.equal(malformed.stdout, "");
  assert.equal(JSON.parse(malformed.stderr).error.code, "INVALID_KEYWORD_INPUT");
  assert.ok(!malformed.stderr.includes("private-criterion"));
});
