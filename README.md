## TL;DR

This project implements document redaction and exact recovery through a standalone CLI.

**Start here: [Interactive examples](examples/README.md).** The examples demonstrate redaction, recovery, and a complete roundtrip.

### Key design choices

- **Confidentiality over readability.** Redaction is case-insensitive and includes partial-word matches. When censoring `beer`, both `beer` and `rootbeer` become `XXXX`. This is intentional.
- **Exact recovery.** The generated recovery key contains encrypted reconstruction metadata, allowing the original document to be restored exactly without persistent storage or session state.
- **Encryption out of the box.** Recovery keys use AES-256-GCM authenticated encryption. A public demonstration secret is provided by default, so no encryption configuration is required to run the examples. This secret is intended exclusively for demonstration, not confidential data.
- **Document integrity.** Recovery requires the exact redacted document and its corresponding recovery key. Modifying the document causes recovery to fail.
- **No external services.** The application runs locally with Node.js and has no runtime dependencies.
- **AI-assisted development, human-led engineering.** AI was used as a technical reviewer, implementation agent, and documentation assistant. Requirements, architectural decisions, trade-offs, and final implementation reviews were led by the author. Significant AI contributions to architectural decisions are explicitly documented in the relevant ADRs.

Parts 1 and 2 are implemented and tested. Part 3 is addressed separately in the [System Design](docs/system-design.md).

The remaining documentation explains the requirements, implementation, architectural decisions, and known limitations.

# Document redaction and recovery

Parts 1 and 2 of the Meltwater technical assignment. Plain-text processing,
stateless encrypted recovery, and two independent CLI commands. No runtime
dependencies or external services are required.

Project documentation:

- [Requirements and acceptance criteria](docs/requirements.md).
- [Technical design for Parts 1 and 2](docs/design.md).
- [Accepted architectural decisions](docs/decisions.md).
- [Completed conceptual system design for Part 3](docs/system-design.md).

The Part 3 design covers encrypted persistence, authorized criterion-based
search, transactional consistency, and external REST API integration. It is
a conceptual deliverable; Part 3 infrastructure is not implemented in this PoC.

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

## Examples

Three independent examples demonstrate a complete redaction/recovery round trip,
standalone redaction, and standalone recovery using a supplied public demo token.
See [the interactive walkthroughs](examples/README.md) for commands, visible
output, expected results, and generated file locations.

## CLI usage

Human-readable output is the default. Redaction prints the actual document,
recovery key, and operation status. Recovery prints the actual recovered text:

```sh
npm run --silent redact -- --text "I like beer and rootbeer." --keywords "beer"
npm run --silent unredact -- --text "I like XXXX and XXXX." --key "RECOVERY_KEY"
```

Replace `RECOVERY_KEY` with the key printed by redaction. The recovered text is
`I like beer and rootbeer.`. Inline text and keys may be visible in process
arguments and shell history; use file-based options for sensitive content.

A complete file roundtrip needs only two commands:

```sh
npm run --silent redact -- \
  --input document.txt --keywords "beer, 'Pepperoni Pizza'" \
  --output redacted.txt --key-output recovery-key.txt

npm run --silent unredact -- \
  --input redacted.txt --key-file recovery-key.txt --output recovered.txt
```

Both commands still display their results. Output files contain only the exact
resulting document, with no labels, normalization, or added newline. The key
output file contains only the recovery token. Parent directories are created
as needed, existing output files are overwritten, and new files are created
with owner-only read/write permissions. The recovered file exactly matches a
valid UTF-8 original. No JSON extraction or external scripts are needed.

| Option | Use |
|---|---|
| `--text <text>` or `--input <file>` | Exactly one document source for either command; an empty inline document is valid. |
| `--keywords <criteria>` | Required for redaction; an empty keyword list is valid. |
| `--key <token>` or `--key-file <file>` | Exactly one recovery-key source for unredaction. |
| `--output <file>` | Write the resulting document on either command. |
| `--key-output <file>` | Save the recovery key on redaction, independently of `--output`. |
| `--json` | Return the original JSON result format through stdout. |

Conflicting document/key sources, duplicate or unknown options, options for the
wrong command, empty file paths, and identical document/key output paths are
rejected. Either recovery-key source can be used with either document source.
File documents are read as UTF-8 without trimming or normalization; surrounding
whitespace is ignored only when reading a recovery-key file.

For programmatic use, request JSON explicitly:

```sh
npm run --silent redact -- --text "I like beer." --keywords "beer" --json
```

With `--json`, redaction returns `document`, `recoveryKey`, and `status`; recovery
returns `{"document":"..."}`. JSON can be combined with both file-output options.
Statuses are `REDACTED`, `EMPTY_DOCUMENT`, `EMPTY_KEYWORDS`, or `NO_MATCHES`.
Every successful redaction operation produces a recovery key, including no-ops.

Warnings and safe structured error diagnostics go to stderr in either output
mode. Exit codes remain 0 for success, 1 for operation/configuration/file-write
failure, and 2 for invalid arguments. Failed validation or authentication writes
no document or key output. No successful stdout is emitted if an output write
fails; multiple file writes are sequential rather than transactional, so an
I/O failure may leave an earlier output file in place.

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
The supplied standalone recovery-key fixture is intentionally public and uses
this demonstration key. It is bound to the exact supplied redacted document.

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

Known limitations, including those identified in code review:

- Processing is in memory; capacity depends on runtime resources. Independent
  regular expressions scan the document per criterion, and token size grows
  with removed content.
- Boundary expansion scans the containing word again for every detected match.
  For M matches and a maximum containing-word length W, expansion can cost
  O(M × W), reaching quadratic time for dense matches within a long word. This
  cost is separate from matching, O(M log M) overlap resolution, and document
  construction. Following ADR-020, Unicode-aware deduplication uses pairwise comparisons:
  O(K + n²m) worst-case time for input length K, n criteria, and maximum criterion
  length m. The single-pass tokenization itself remains linear.
- Inline documents (`--text`), recovery keys (`--key`), and keyword criteria
  (`--keywords`) may be exposed through process arguments and shell history.
  Prefer `--input` and `--key-file` for sensitive documents and recovery keys.
  Reading criteria from a file via command substitution still exposes their
  contents in arguments; the CLI has no file-based keyword option. File paths
  are also visible. Keep private encryption secrets in `REDACTION_SECRET`,
  rather than command-line arguments.
- Input documents must be valid UTF-8 text. The CLI uses Node.js UTF-8 decoding
  without strict byte validation; malformed byte sequences are replaced during
  decoding, so arbitrary binary or invalid UTF-8 files cannot round-trip byte
  for byte. Exact byte recovery assumes valid UTF-8 inputs and unchanged file
  contents, including BOMs, tabs, and line endings.
- Unicode normalization and grapheme segmentation are outside scope. Words use
  Unicode letter and number categories; combining marks are not part of those
  categories. Matching and deduplication follow JavaScript `/iu` semantics,
  rather than locale-specific casing or full Unicode case folding.
- Sequential redactions require retaining the keys and applying them in reverse
  order. Token loss, revocation, secret rotation, and production key management
  are not handled by this PoC. Tokens bind document content, so identical redacted
  documents cannot be distinguished by identity.
- The CLI has no access control. The public demonstration secret provides no
  meaningful protection; anyone who knows it can decrypt or forge demo tokens.
  The conceptual Part 3 design addresses persistence, authorization, search,
  and external integration; those capabilities remain unimplemented here.
