# Document redaction and recovery

Parts 1 and 2 of the Meltwater technical assignment. Plain-text processing,
stateless encrypted recovery, and two independent CLI commands. No runtime
dependencies or external services are required.

## Setup and verification

Use Node.js 24 and npm. TypeScript 5.9 and Node.js type definitions are
development dependencies, pinned through `package-lock.json`.

```sh
npm ci
npm run build
npm test
npm run demo
```

`npm test` compiles with TypeScript strict mode and executes the native Node.js
unit, integration, and CLI tests. Test names reference acceptance criteria
AC-01 through AC-11. `npm run demo` builds, creates synthetic UTF-8 files,
executes redaction and recovery in independent npm/Node.js processes, and
asserts byte-for-byte equality of the original and recovered files. It covers
overlapping phrases, case-insensitive and partial-word matching, quoted phrases,
an existing `XXXX` marker, tabs, Unicode, and multiline content. Its temporary
files are removed on completion.

## CLI usage

After building:

```sh
npm run --silent redact -- \
  --input document.txt \
  --keywords "beer, 'Pepperoni Pizza'" > result.json
```

Redaction returns JSON containing `document`, `recoveryKey`, and `status`.
Statuses are `REDACTED`, `EMPTY_DOCUMENT`, `EMPTY_KEYWORDS`, or `NO_MATCHES`.
Every successful operation produces a recovery key, including no-ops.

Extract the document and token into separate files without adding whitespace
to the document:

```sh
node --input-type=module -e '
import { readFileSync, writeFileSync } from "node:fs";
const result = JSON.parse(readFileSync("result.json", "utf8"));
writeFileSync("redacted.txt", result.document);
writeFileSync("recovery-key.txt", result.recoveryKey);
'

npm run --silent unredact -- \
  --input redacted.txt \
  --key-file recovery-key.txt > recovered.json

node --input-type=module -e '
import { readFileSync, writeFileSync } from "node:fs";
writeFileSync("recovered.txt", JSON.parse(readFileSync("recovered.json", "utf8")).document);
'
```

Recovery returns `{"document":"..."}`. The input document is read as UTF-8
without trimming or normalization. Surrounding whitespace in the recovery-key
file is ignored. Success JSON is written exclusively to stdout; safe errors
and warnings go to stderr. Exit codes are 0 for success, 1 for operation or
configuration failure, and 2 for invalid arguments. Duplicate options, unknown
options, missing values, and positional arguments are rejected.

Keywords are separated by whitespace or commas. Straight single/double quotes
and paired typographic quotes (`‘…’`, `“…”`) delimit phrases. Empty criteria are
ignored and duplicates are removed case-insensitively. Phrase whitespace is
flexible. Apostrophes inside unquoted words are preserved. Quotes cannot be
nested or escaped; a closing quote must be followed by a separator or end of
input.

Matches are literal and case-insensitive. Entire affected alphanumeric words
are removed, using Unicode letter and number categories. Overlapping regions
are merged; adjacent regions remain separate. Each final region becomes
`XXXX`. Existing markers are preserved unless explicitly matched. Recovery
uses authenticated offsets rather than searching for marker strings.

## Encryption configuration

Set `REDACTION_SECRET` to an unpadded Base64URL-encoded 32-byte key. Generate
one with native Node.js:

```sh
export REDACTION_SECRET="$(node --input-type=module -e 'import { randomBytes } from "node:crypto"; console.log(randomBytes(32).toString("base64url"))')"
```

Use the same secret for redaction and recovery, including across independent
processes. An invalid explicitly configured secret is rejected.

Without that environment variable, the application uses the fixed public
demonstration key `AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8` and emits a
warning on stderr. This key provides no meaningful confidentiality or
authenticity against anyone who knows it. Use a securely managed private key
for confidential content. Recovery tokens and recovered output are sensitive.

Tokens use `v1.<nonce>.<ciphertext>.<authTag>` with canonical Base64URL encoding,
AES-256-GCM, a fresh 12-byte random nonce, and a 16-byte authentication tag.
AAD is the UTF-8 JSON encoding of `["v1", redactedDocument]`. Authenticated
metadata contains only reconstruction offsets and original text. Document
changes, token tampering, and wrong secrets fail authentication without
returning partial recovered content.

## Components and limitations

`src/` contains the domain types, keyword parser, redaction engine, recovery
engine, Recovery Provider interface and encrypted implementation, Document
Service, and CLI. Pure processing is independent of the CLI and cryptography.
Tests and the reproducible demonstration are under `tests/`. Approved
requirements, architecture, and decisions remain in `docs/`.

Processing is in memory; capacity depends on runtime resources. Independent
regular expressions scan the document per criterion, and token size grows
with removed content. Unicode normalization and grapheme segmentation are
outside scope; combining marks are not alphanumeric boundaries. Sequential
redactions require retaining the keys and applying them in reverse order.
Token loss, revocation, secret rotation, and production key management are
not handled by this PoC. Tokens bind document content, so identical redacted
documents cannot be distinguished by identity. Part 3 is not implemented.
