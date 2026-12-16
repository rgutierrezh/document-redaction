import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const demoDocument = "Existing XXXX stays.\nAlpha BETA gamma delta!\nBEERhouse and rootbeer; Pepperoni\tPizza.\nUnicode: café 🙂.\n";
export const demoKeywords = '"alpha beta" "beta gamma" beer ‘Pepperoni Pizza’';
export const demoRedacted = "Existing XXXX stays.\nXXXX delta!\nXXXX and XXXX; XXXX.\nUnicode: café 🙂.\n";

export function runCli(args: string[], secret: string | null = Buffer.alloc(32, 9).toString("base64url")) {
  const env = { ...process.env };
  delete env.REDACTION_SECRET;
  if (secret !== null) env.REDACTION_SECRET = secret;
  return spawnSync(process.execPath, [fileURLToPath(new URL("../src/cli.js", import.meta.url)), ...args], {
    encoding: "utf8", env,
  });
}
