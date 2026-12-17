import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createDocumentService } from "./document-service.js";
import { createEncryptedTokenProvider } from "./encrypted-token-provider.js";
import { ApplicationError } from "./errors.js";

function parseArguments(args: string[]) {
  try {
    const command = args[0];
    if (command !== "redact" && command !== "unredact") throw new Error();
    const parsed = parseArgs({
      args: args.slice(1),
      options: {
        input: { type: "string" },
        text: { type: "string" },
        json: { type: "boolean" },
        output: { type: "string" },
        keywords: { type: "string" },
        "key-output": { type: "string" },
        key: { type: "string" },
        "key-file": { type: "string" },
      },
      strict: true,
      allowPositionals: false,
      tokens: true,
    });
    const seen = new Set<string>();
    for (const token of parsed.tokens) {
      if (token.kind !== "option" || seen.has(token.name)) throw new Error();
      if ((command === "redact" && ["key", "key-file"].includes(token.name)) ||
          (command === "unredact" && ["keywords", "key-output"].includes(token.name))) throw new Error();
      seen.add(token.name);
    }
    const input = parsed.values.input;
    const text = parsed.values.text;
    const keywords = parsed.values.keywords;
    const key = parsed.values.key;
    const keyFile = parsed.values["key-file"];
    const output = parsed.values.output;
    const keyOutput = parsed.values["key-output"];
    if ((input === undefined) === (text === undefined) ||
        (input !== undefined && input.length === 0) ||
        (command === "redact" && typeof keywords !== "string") ||
        (command === "unredact" && (key === undefined) === (keyFile === undefined)) ||
        [key, keyFile, output, keyOutput].some((value) => value !== undefined && value.length === 0) ||
        (output !== undefined && keyOutput !== undefined && resolve(output) === resolve(keyOutput))) throw new Error();
    return { command, input, text, keywords, key, keyFile, output, keyOutput, json: parsed.values.json === true };
  } catch {
    // Native argument errors can echo arguments containing sensitive data.
    throw new ApplicationError("INVALID_ARGUMENTS", "Usage: redact (--text <text> | --input <file>) --keywords <criteria> [--output <file>] [--key-output <file>] [--json] | unredact (--text <text> | --input <file>) (--key <token> | --key-file <file>) [--output <file>] [--json].");
  }
}

async function saveFile(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content, { encoding: "utf8", mode: 0o600 });
}

async function main(): Promise<void> {
  const args = parseArguments(process.argv.slice(2));
  const service = createDocumentService(createEncryptedTokenProvider());
  const document = args.text ?? await readFile(args.input!, "utf8");
  if (args.command === "redact") {
    const result = await service.redact(document, args.keywords!);
    if (args.keyOutput !== undefined) await saveFile(args.keyOutput, result.recoveryKey);
    if (args.output !== undefined) await saveFile(args.output, result.document);
    process.stdout.write(args.json ? `${JSON.stringify(result)}\n`
      : `Redacted document:\n${result.document}${result.document.endsWith("\n") ? "" : "\n"}\nRecovery key: ${result.recoveryKey}\nStatus: ${result.status}\n`);
  } else {
    const recoveryKey = args.key ?? (await readFile(args.keyFile!, "utf8")).trim();
    const recovered = await service.unredact(document, recoveryKey);
    if (args.output !== undefined) await saveFile(args.output, recovered);
    process.stdout.write(args.json ? `${JSON.stringify({ document: recovered })}\n` : recovered);
  }
}

try {
  await main();
} catch (error: unknown) {
  const diagnostic = error instanceof ApplicationError
    ? { code: error.code, message: error.message }
    : { message: "Operation failed. Check input/output files and available runtime resources." };
  process.stderr.write(`${JSON.stringify({ error: diagnostic })}\n`);
  process.exitCode = error instanceof ApplicationError && error.code === "INVALID_ARGUMENTS" ? 2 : 1;
}
