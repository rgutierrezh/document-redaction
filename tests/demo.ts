import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { demoDocument, demoKeywords, demoRedacted } from "./cli-fixture.js";

const directory = await mkdtemp(join(tmpdir(), "meltwater-demo-"));
const original = join(directory, "original.txt");
const redacted = join(directory, "redacted.txt");
const keyFile = join(directory, "recovery-key.txt");
const recovered = join(directory, "recovered.txt");
const env = { ...process.env };
delete env.REDACTION_SECRET;

function invoke(command: string, args: string[]) {
  const result = spawnSync("npm", ["run", "--silent", command, "--", "--json", ...args], {
    cwd: fileURLToPath(new URL("../../", import.meta.url)), encoding: "utf8", env,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /demonstration secret/u);
  process.stderr.write(result.stderr);
  return JSON.parse(result.stdout) as { document: string; recoveryKey?: string; status?: string };
}

try {
  await writeFile(original, demoDocument);
  const result = invoke("redact", ["--input", original, "--keywords", demoKeywords, "--output", redacted, "--key-output", keyFile]);
  assert.equal(result.document, demoRedacted);
  assert.equal(result.status, "REDACTED");
  assert.equal(typeof result.recoveryKey, "string");
  assert.equal(await readFile(redacted, "utf8"), result.document);
  assert.equal(await readFile(keyFile, "utf8"), result.recoveryKey);
  const restored = invoke("unredact", ["--input", redacted, "--key-file", keyFile, "--output", recovered]);
  const originalBytes = await readFile(original);
  const recoveredBytes = await readFile(recovered);
  assert.deepEqual(recoveredBytes, originalBytes);
  console.log(JSON.stringify({
    original: demoDocument, keywords: demoKeywords,
    redaction: { document: result.document, status: result.status, recoveryKeyGenerated: true },
    recovery: restored, exactByteMatch: true, originalBytes: originalBytes.length, recoveredBytes: recoveredBytes.length,
  }, null, 2));
} finally {
  await rm(directory, { recursive: true, force: true });
}
