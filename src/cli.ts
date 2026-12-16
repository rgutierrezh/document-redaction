import { readFile } from "node:fs/promises";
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
      options: command === "redact"
        ? { input: { type: "string" }, keywords: { type: "string" } }
        : { input: { type: "string" }, "key-file": { type: "string" } },
      strict: true,
      allowPositionals: false,
      tokens: true,
    });
    const seen = new Set<string>();
    for (const token of parsed.tokens) {
      if (token.kind !== "option" || seen.has(token.name)) throw new Error();
      seen.add(token.name);
    }
    const input = parsed.values.input;
    const keywords = parsed.values.keywords;
    const keyFile = parsed.values["key-file"];
    if (typeof input !== "string" || input.length === 0 ||
        (command === "redact" && typeof keywords !== "string") ||
        (command === "unredact" && (typeof keyFile !== "string" || keyFile.length === 0))) throw new Error();
    return { command, input, keywords: keywords as string | undefined, keyFile: keyFile as string | undefined };
  } catch {
    // Native argument errors can echo arguments containing sensitive data.
    throw new ApplicationError("INVALID_ARGUMENTS", "Usage: redact --input <file> --keywords <criteria> | unredact --input <file> --key-file <file>.");
  }
}

async function main(): Promise<void> {
  const args = parseArguments(process.argv.slice(2));
  const service = createDocumentService(createEncryptedTokenProvider());
  const document = await readFile(args.input, "utf8");
  const result = args.command === "redact"
    ? await service.redact(document, args.keywords!)
    : { document: await service.unredact(document, (await readFile(args.keyFile!, "utf8")).trim()) };
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

try {
  await main();
} catch (error: unknown) {
  const diagnostic = error instanceof ApplicationError
    ? { code: error.code, message: error.message }
    : { message: "Operation failed. Check input files and available runtime resources." };
  process.stderr.write(`${JSON.stringify({ error: diagnostic })}\n`);
  process.exitCode = error instanceof ApplicationError && error.code === "INVALID_ARGUMENTS" ? 2 : 1;
}
