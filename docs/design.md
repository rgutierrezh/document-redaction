
# Technical Design

## 1. Overview

This document describes the technical design of the
document redaction and unredaction program defined
in requirements.md.

The implementation covers Parts 1 and 2 of the assignment.

The design prioritizes correctness, confidentiality,
portability, maintainability, and minimal dependencies.

The proposed architecture for Part 3 is documented
separately in system-design.md.

## 2. Technology Stack

| Component | Technology |
|---|---|
| Runtime | Node.js |
| Language | TypeScript |
| Interface | Command-line interface |
| Cryptography | Node.js native crypto module |
| Persistence | None |
| Processing model | In-memory |
| Package manager | npm |

### 2.1 Technology Selection

Node.js and TypeScript were selected to align with
Meltwater's technology stack and leverage the author's
professional experience.

The implementation will favor native Node.js capabilities
over third-party runtime dependencies.

### 2.2 Dependency Strategy

- Avoid application frameworks.
- Avoid external runtime services.
- Use native Node.js cryptographic capabilities.
- Introduce third-party dependencies only when justified.
- Keep development dependencies separate from runtime
  dependencies.


## 3. Component Architecture

The application follows a modular functional design.

Components are organized by responsibility rather than
through class hierarchies or application frameworks.

### 3.1 Components

#### CLI

- Parse command-line arguments.
- Invoke document operations.
- Present operation results and errors.

#### Document Service

- Orchestrate redaction and unredaction operations.
- Coordinate keyword parsing and document processing.
- Delegate recovery metadata management to a
  Recovery Provider.

#### Keyword Parser

- Parse and validate keyword input.
- Identify individual keywords and phrases.
- Remove duplicate and empty entries.

#### Redaction Engine

- Identify matches against the original document.
- Expand matches according to word boundary rules.
- Merge overlapping redaction regions.
- Generate the redacted document and recovery metadata.

#### Recovery Engine

- Reconstruct the original document using validated
  recovery metadata.
- Preserve the original document content exactly.

#### Recovery Provider

- Define the contract for creating recovery keys and
  resolving recovery metadata.
- Validate the association between recovery metadata
  and the provided redacted document.
- Abstract the underlying recovery mechanism.
```text
interface RecoveryProvider {
createKey(
document: string,
metadata: RecoveryMetadata
): Promise<string>;

resolveKey(
document: string,
recoveryKey: string
): Promise<RecoveryMetadata>;
}
```

#### Encrypted Token Provider

- Implement the Recovery Provider contract.
- Serialize and deserialize recovery metadata.
- Encrypt and authenticate recovery tokens using AES-GCM.
- Use the redacted document as Additional Authenticated
  Data (AAD).

### 3.2 Dependency Management

The Document Service depends on the Recovery Provider
abstraction rather than a concrete recovery mechanism.

Dependencies are supplied through explicit functional
composition without a dependency injection framework.

The Redaction Engine and Recovery Engine remain
independent of cryptography, persistence, and the CLI.

### 3.3 Execution Model

Text processing components are synchronous,
deterministic, and free of external side effects.

The Recovery Provider exposes an asynchronous contract
to accommodate potential future I/O-based implementations.

### 3.4 Extensibility

The PoC implements only the Encrypted Token Provider.

A future persistent recovery provider could store
recovery metadata and return opaque identifiers without
modifying the core document processing engines.

Document persistence, search, indexing, and external
consumer integration are addressed separately in
system-design.md.


## 4. Domain Model

### 4.1 Position and Range Conventions

All document positions are represented as zero-based
UTF-16 code unit offsets.

Ranges follow the half-open interval convention
[start, end), where start is inclusive and end is
exclusive.

Range length is calculated as end - start.

Two coordinate systems are distinguished:

- Original document coordinates: used for match detection,
  word boundary expansion, and overlap resolution.
- Redacted document coordinates: used for recovery
  metadata and document reconstruction.

Recovery entries store the starting offset of the
generated redaction marker and the original text.

The ending offset of a redaction marker is derived
from its fixed length of four UTF-16 code units.

Unicode-aware matching and word boundary detection
must not split surrogate pairs.

Original document content must not be normalized or
modified outside the identified redaction regions.


### 4.2 Domain Types

#### Keyword

Represents a parsed and validated censorship criterion.

```typescript
type KeywordKind = "WORD" | "PHRASE";

interface Keyword {
  value: string;
  kind: KeywordKind;
}
```

#### Match

Represents an individual match after word boundary
expansion and before overlap resolution.

Positions refer to the original document.

```typescript
type MatchKind = "EXACT" | "CONTAINS";

interface Match {
  start: number;
  end: number;
  keyword: Keyword;
  kind: MatchKind;
}
```

#### RedactionRegion

Represents a final redaction region after overlap
resolution, retaining all associated matches.

```typescript
interface RedactionRegion {
  start: number;
  end: number;
  matches: Match[];
}
```

#### RecoveryMetadata

Contains the information required to reconstruct
the original document.

Offsets refer to the redacted document.

```typescript
interface RecoveryEntry {
  offset: number;
  originalText: string;
}

interface RecoveryMetadata {
  redactions: RecoveryEntry[];
}
```

#### RedactionResult

Represents the public result of a successful
redaction operation.

```typescript
type RedactionStatus =
  | "REDACTED"
  | "EMPTY_DOCUMENT"
  | "EMPTY_KEYWORDS"
  | "NO_MATCHES";

interface RedactionResult {
  document: string;
  recoveryKey: string;
  status: RedactionStatus;
}
```

### 4.3 Metadata Separation

Matching metadata and recovery metadata serve
different purposes and are maintained separately.

Matching metadata retains censorship criteria,
match classifications, and original document ranges.

Recovery metadata contains only the information
required to reconstruct the original document.

Matching metadata is not included in the recovery
token.

This separation allows future persistence and
indexing mechanisms to consume matching metadata
without coupling search capabilities to document
reconstruction.


## 5. Redaction Algorithm

The redaction algorithm consists of five stages:

1. Parse and validate censorship criteria.
2. Detect matches against the original document.
3. Expand matches to affected word boundaries.
4. Merge overlapping redaction regions.
5. Build the redacted document and recovery metadata.

Recovery token generation is handled separately by
the Document Service through the Recovery Provider.

### 5.1 Match Detection

Use an independent regular expression for each
unique keyword or phrase.

Regular expressions must:

- Perform case-insensitive, Unicode-aware matching.
- Escape user-provided regular expression metacharacters.
- Treat censorship criteria as literal text patterns.
- Allow one or more whitespace characters between
  the words of a phrase.
- Detect all occurrences, including overlapping matches.
- Preserve original document offsets.

All matching operations are performed against the
original, unmodified document.

The original document must not be converted to lowercase
or otherwise normalized before matching.

Match detection and word boundary expansion are
performed as separate stages.

The expected search cost grows with document length
and the number of unique censorship criteria.

Multi-pattern search optimizations are outside the
current implementation scope.


### 5.2 Word Boundary Expansion

Expand each detected match to the boundaries of the
affected alphanumeric words.

Use Unicode letter and number categories (\p{L} and
\p{N}) to identify alphanumeric characters.

For each detected match:

1. Expand the starting offset to the left while the
   preceding Unicode code point is alphanumeric.
2. Expand the ending offset to the right while the
   following Unicode code point is alphanumeric.
3. Classify the match as EXACT when neither boundary
   changes.
4. Classify the match as CONTAINS when either boundary
   changes.

Apply the same boundary expansion algorithm to both
individual keywords and phrases.

Preserve punctuation and delimiters outside the
resulting redaction region.

Boundary expansion must respect Unicode code point
boundaries while maintaining UTF-16 offsets.

Unicode normalization and advanced grapheme
segmentation are outside the PoC scope.

#### Performance Considerations

Boundary expansion is performed independently for
each detected match.

Worst-case time complexity is O(MN), where M is
the number of detected matches and N is the
document length.

Repeated matches within long alphanumeric sequences
may cause redundant boundary traversal.

Precomputed or cached word boundaries represent a
potential optimization outside the current PoC scope.


### 5.3 Overlap Resolution

Use a sort-and-merge interval algorithm to consolidate
overlapping matches into final redaction regions.

Algorithm:

1. Return an empty collection when no matches exist.
2. Sort matches by starting offset in ascending order,
   using the ending offset as a secondary sorting key.
3. Initialize the current region with the first match.
4. Iterate through the remaining matches.
5. If the next match overlaps the current region:
  - Extend the ending offset to the maximum ending offset.
  - Append the associated match metadata.
6. Otherwise:
  - Finalize the current region.
  - Initialize a new region with the next match.
7. Finalize the last region.

Two intervals overlap when:

    next.start < current.end

Adjacent intervals must remain separate.

The resulting regions must:

- Be sorted by starting offset.
- Contain no overlapping intervals.
- Preserve all associated match metadata.
- Cover every detected and expanded match.
- Produce redaction output independent of keyword order.

Complexity, where M is the number of detected matches:

- Sorting: O(M log M).
- Merging: O(M).
- Total time complexity: O(M log M).
- Auxiliary space complexity: O(M).


### 5.4 Document Reconstruction and Replacement

Construct the redacted document from left to right
using the sorted, non-overlapping redaction regions.

Maintain the following variables:

- cursor: current position in the original document.
- outputLength: current length of the redacted output.
- fragments: ordered collection of output fragments.
- recoveryEntries: ordered collection of recovery entries.

For each redaction region:

1. Extract the unchanged text between the cursor and
   the region's starting offset.
2. Append the unchanged text to the output fragments.
3. Increase outputLength by the unchanged text length.
4. Create a recovery entry containing:
  - offset: current outputLength.
  - originalText: original content of the region.
5. Append the literal XXXX to the output fragments.
6. Increase outputLength by four UTF-16 code units.
7. Advance the cursor to the region's ending offset.

After processing all regions:

1. Append the remaining original document content.
2. Join the output fragments into a single string.
3. Return the redacted document and recovery metadata.

When no redaction regions exist, return the original
document with an empty collection of recovery entries.

The original document must remain unchanged.

Complexity, where N is the original document length
and R is the number of final redaction regions:

- Time complexity: O(N + R).
- Space complexity: O(N + R).

These estimates exclude matching and overlap resolution.


## 6. Recovery Algorithm

The recovery mechanism consists of three stages:

1. Recovery token serialization and formatting.
2. Authenticated encryption and validation.
3. Original document reconstruction.

Cryptographic operations are encapsulated within
the Encrypted Token Provider.

Document reconstruction is handled independently
by the Recovery Engine.

### 6.1 Recovery Token Format

Represent recovery tokens using the following format:

    v1.<nonce>.<ciphertext>.<authTag>

The token consists of four dot-separated components:

- Version: recovery token format identifier.
- Nonce: randomly generated initialization vector.
- Ciphertext: encrypted recovery metadata.
- Authentication tag: authenticated encryption tag.

Encode all binary components using Base64URL.

Serialize RecoveryMetadata as JSON before encryption.

Use the following cryptographic parameters:

| Parameter | Value |
|---|---|
| Algorithm | AES-256-GCM |
| Encryption key length | 32 bytes |
| Nonce length | 12 bytes |
| Authentication tag length | 16 bytes |
| Serialization | JSON |
| Binary encoding | Base64URL |
| Text encoding | UTF-8 |
| Format version | v1 |

Generate a fresh random nonce for every encryption
operation using a cryptographically secure random
number generator.

Include the format version and exact redacted document
content in the Additional Authenticated Data (AAD).

Encode AAD components unambiguously and consistently.

The encryption secret must never be included in the
recovery token.

Use native Node.js cryptographic and serialization
capabilities without additional runtime dependencies.


### 6.2 Authenticated Encryption and Validation

#### Secret Configuration

Read the encryption secret from the REDACTION_SECRET
environment variable.

The configured secret must be a Base64URL-encoded
32-byte encryption key.

When the environment variable is not defined, use
a fixed demonstration secret and emit a security
warning to stderr.

Reject invalid secret configurations without falling
back to the demonstration secret.

Do not implement password-based key derivation or
external secret management services.

#### Additional Authenticated Data

Construct AAD using the JSON representation of an
array containing the token version and the exact
redacted document.

    Buffer.from(
      JSON.stringify([version, redactedDocument]),
      "utf8"
    )

Use the same representation during encryption and
decryption.

Do not normalize or otherwise modify the document
before constructing AAD.

#### Encryption

1. Serialize RecoveryMetadata as JSON.
2. Encode the serialized metadata as UTF-8.
3. Generate a fresh 12-byte nonce using randomBytes().
4. Construct AAD from the version and redacted document.
5. Encrypt the serialized metadata using AES-256-GCM.
6. Obtain the 16-byte authentication tag.
7. Encode the binary components using Base64URL.
8. Assemble the versioned recovery token.

#### Decryption and Validation

1. Validate the number of token components.
2. Validate the token format version.
3. Validate Base64URL encoding.
4. Validate nonce and authentication tag lengths.
5. Construct AAD from the version and provided document.
6. Perform authenticated decryption using AES-256-GCM.
7. Parse the authenticated plaintext as JSON.
8. Validate the RecoveryMetadata structure.
9. Return validated recovery metadata.

Decrypted content must not be consumed before
authenticated decryption completes successfully.

Authentication failures must produce a generic error
without distinguishing between token corruption,
document modification, or an incorrect encryption secret.

Runtime validation must not rely solely on TypeScript
type declarations.

Never include encryption secrets, decrypted metadata,
or sensitive document content in diagnostic errors.

#### Security Limitations

The demonstration secret is publicly known and does
not provide meaningful confidentiality or authenticity
against parties with access to it.

Production usage requires securely generated secrets,
restricted access, and appropriate key management.


### 6.3 Original Document Reconstruction

Reconstruct the original document from left to right
using authenticated and validated recovery entries.

#### Recovery Entry Validation

Before reconstruction, validate that:

- Recovery entries are provided as an array.
- Each offset is a non-negative safe integer.
- Each redaction marker falls within document boundaries.
- Entries are ordered by ascending offset.
- Redaction marker ranges do not overlap.
- Each originalText value is a non-empty string.
- The literal XXXX exists at each specified offset.

Reject the entire recovery operation if any entry
fails validation.

#### Reconstruction Algorithm

Maintain the following variables:

- cursor: current position in the redacted document.
- fragments: ordered collection of output fragments.

For each recovery entry:

1. Extract the unchanged text between the cursor
   and the recovery entry offset.
2. Append the unchanged text to the output fragments.
3. Append the originalText value to the output fragments.
4. Advance the cursor to the recovery entry offset
   plus four UTF-16 code units.

After processing all recovery entries:

1. Append the remaining redacted document content.
2. Join the output fragments into a single string.
3. Return the reconstructed document.

When no recovery entries exist, return the provided
document unchanged after successful authentication.

Preserve all occurrences of XXXX that are not
associated with recovery entries.

The reconstruction algorithm must not modify the
provided document or recovery metadata.

Complexity, where D is the redacted document length,
S is the total recovered content length, and R is
the number of recovery entries:

- Time complexity: O(D + S + R).
- Space complexity: O(D + S + R).

These estimates exclude token decoding,
authenticated decryption, and JSON parsing.


## 7. Document Service

The Document Service orchestrates application operations
without implementing matching, reconstruction,
cryptography, or user interface logic.

### 7.1 Public Contract

    interface DocumentService {
      redact(
        document: string,
        keywordInput: string
      ): Promise<RedactionResult>;

      unredact(
        document: string,
        recoveryKey: string
      ): Promise<string>;
    }

Provide the RecoveryProvider through functional
dependency injection.

    function createDocumentService(
      recoveryProvider: RecoveryProvider
    ): DocumentService;

### 7.2 Operation Flows

#### Redact

1. Parse and validate keyword input.
2. Determine whether processing is required.
3. Execute the Redaction Engine when applicable.
4. Generate a recovery key through the RecoveryProvider.
5. Return the document, recovery key, and operation status.

#### Unredact

1. Resolve authenticated recovery metadata through
   the RecoveryProvider.
2. Validate recovery entries against the provided document.
3. Execute the Recovery Engine.
4. Return the reconstructed original document.

### 7.3 Operation Status

Evaluate conditions in the following precedence order:

1. Invalid keyword input: reject the operation.
2. Empty document: EMPTY_DOCUMENT.
3. Empty keyword collection: EMPTY_KEYWORDS.
4. No matching regions: NO_MATCHES.
5. Successful redaction: REDACTED.

Validate keyword input even when the document is empty.

Every successful redaction operation must generate
a recovery key, including operations that do not
modify the document.

### 7.4 Error Handling

Use typed application errors with machine-readable
error codes and safe diagnostic messages.

Supported error codes:

- INVALID_KEYWORD_INPUT
- INVALID_SECRET
- INVALID_RECOVERY_TOKEN
- UNSUPPORTED_TOKEN_VERSION
- AUTHENTICATION_FAILED
- INVALID_RECOVERY_METADATA
- INVALID_ARGUMENTS

The CLI is responsible for presenting errors and
determining process exit codes.

The Document Service must not write to the console,
terminate the process, or depend on CLI-specific logic.


## 8. CLI and Development Toolchain

### 8.1 Command-Line Interface

Expose two independent commands with human-readable output by default:

    npm run --silent redact -- --text "I like beer and rootbeer." --keywords "beer"

    npm run --silent unredact -- --text "I like XXXX and XXXX." --key "RECOVERY_KEY"

A file roundtrip requires no JSON extraction or external scripts:

    npm run --silent redact -- \
      --input document.txt --keywords "beer, 'Pepperoni Pizza'" \
      --output redacted.txt --key-output recovery-key.txt

    npm run --silent unredact -- \
      --input redacted.txt --key-file recovery-key.txt --output recovered.txt

#### Argument Contract

- Require exactly one of --text and --input on either command.
- Permit empty --text and --keywords values as valid no-op inputs.
- Require --keywords on redaction.
- Require exactly one of --key and --key-file on recovery.
- Allow either document source with either recovery-key source.
- Support --output on both commands and --key-output on redaction.
- Support --json on both commands, independently of file outputs.
- Reject conflicting input sources, duplicate/unknown options,
  options for the wrong command, missing values, empty paths or
  inline keys, and identical resolved document/key output paths.

Read file documents as UTF-8 without trimming or normalization.
Read --text exactly as received through argv. Only --key-file
contents have surrounding whitespace trimmed; inline keys are literal.

#### Human-Readable Results

Redaction prints the actual document followed by its key and status:

    Redacted document:
    I like XXXX and XXXX.

    Recovery key: <generated recovery key>
    Status: REDACTED

Recovery prints only the actual recovered document, without labels or
an added newline. Redaction presentation separates the document from
metadata with newlines; these presentation characters are not part of
any document written through --output.

#### JSON Compatibility

With --json, preserve the previous stdout JSON contract exactly.
Redaction returns:

    {
      "document": "...",
      "recoveryKey": "...",
      "status": "REDACTED"
    }

Recovery returns:

    {
      "document": "..."
    }

Serialize successful JSON results on one line followed by a newline.
Do not include human-readable labels in JSON mode.

#### Direct File Outputs

After a successful service operation, write only the resulting document
through --output, with no added newline, labels, or normalization.
Write only the recovery token through --key-output. Both options are
optional and do not suppress terminal output in either mode.

Create parent directories as needed. Overwrite explicitly selected output
files and create new files with mode 0600. Existing file permissions remain
unchanged. When both outputs are requested, write the key first, then the
document. The writes are sequential rather than transactional: a file I/O
failure may leave an earlier output file in place.

Perform argument validation and the full service operation before creating
output files or directories. Failed keyword validation or recovery
authentication must not modify either output. Emit successful stdout only
after all requested file writes finish.

#### Input and Security Limitations

File documents must be valid UTF-8. Exact byte recovery does not apply to
arbitrary binary data or malformed UTF-8 sequences replaced during decoding.

Inline --text, --key, and --keywords values may be exposed through process
inspection and shell history. Recommend --input and --key-file for sensitive
documents and recovery keys. Populating --keywords from a file still exposes
its contents in argv. Private encryption secrets remain configured through
REDACTION_SECRET; do not pass them as CLI arguments.

All existing authenticated recovery, document-integrity validation, safe
error messages, and processing semantics remain unchanged. The CLI adds
only input, presentation, and output-file responsibilities.

### 8.2 Output and Exit Codes

- Write human-readable successful results to stdout by default.
- With --json, write only the compatible JSON result to stdout.
- Write warnings and structured JSON diagnostic errors to stderr in both modes.
- Never return partially recovered content on validation/authentication failure.
- Never expose sensitive content in diagnostic messages.
- Do not emit successful stdout if an operation or requested file write fails.

Exit codes remain:

- 0: Successful operation and requested file writes.
- 1: Operation, configuration, or file I/O failure.
- 2: Invalid command-line arguments.

### 8.3 Development Toolchain

- Node.js 24 LTS.
- TypeScript 5.9.
- npm package manager.
- ECMAScript modules (ESM).
- TypeScript compiler (tsc).
- Native util.parseArgs for argument parsing.
- Native fs/promises for file operations.
- Native node:test for automated testing.
- Native node:assert/strict for assertions.
- Native node:crypto for cryptographic operations.

Use TypeScript strict mode.

Keep runtime dependencies at zero.

Provide npm scripts for building, testing, redaction,
and recovery.

Commit the package lockfile to ensure reproducible
dependency installation.


## 9. Keyword Input Parser

Implement a deterministic, single-pass parser using
three states:

- BETWEEN_TOKENS
- UNQUOTED
- QUOTED

### Parsing Rules

- Recognize whitespace and commas as separators
  outside quoted phrases.
- Recognize straight and typographic single and
  double quotation mark pairs.
- Recognize opening quotation marks only at the
  beginning of a token.
- Preserve apostrophes within unquoted keywords.
- Preserve commas within quoted phrases.
- Trim leading and trailing whitespace from phrases.
- Normalize internal phrase whitespace for matching
  and deduplication.
- Ignore empty tokens and redundant separators.
- Deduplicate criteria case-insensitively while
  preserving their first occurrence.
- Require a separator or end of input immediately
  after a closing quotation mark.
- Reject unclosed quoted phrases.
- Do not support nested quotation marks or escape
  sequences.

Classify unquoted tokens as WORD and quoted tokens
as PHRASE.

Complete parsing and validation before executing
any redaction operation.

### Case-Insensitive Deduplication

Use escaped, full-string regular expressions with
the Unicode and case-insensitive flags to determine
criterion equivalence.

Preserve the first equivalent criterion.

Do not use lowercase string transformations as
deduplication identities, because their Unicode
semantics differ from regular expression matching.

Compile retained criterion expressions once and
reuse them during subsequent comparisons.

Complexity, where K is the input length, n is the
number of criteria, and m is the maximum criterion
length:

- Worst-case time complexity: O(K + n²m).
- Space complexity: O(K).

The additional comparison cost is accepted to
prioritize correctness and confidentiality.



## 10. Testing Strategy

Use the native Node.js test runner and assertion library.

### Unit Tests

Test individual components independently:

- Keyword Parser.
- Match detection and classification.
- Word boundary expansion.
- Overlap resolution.
- Redacted document construction.
- Recovery metadata validation.
- Original document reconstruction.
- Encrypted Token Provider.

### Integration Tests

Test complete Document Service operations using
the actual Encrypted Token Provider.

Verify:

- Redaction and recovery round trips.
- Empty and no-match operations.
- Sequential redaction and recovery.
- Document and token integrity.
- Secret configuration.
- Unicode and whitespace preservation.

### End-to-End Tests

Execute the CLI in independent processes using
temporary input files.

Verify default human-readable and explicit JSON output,
inline/file input combinations, conflicting options, exact
document/key file outputs, failure behavior, exit codes,
diagnostic output, and recovery across process executions.

### Testing Principles

- Trace tests to documented acceptance criteria.
- Assert observable behavior rather than internal
  implementation details.
- Do not mock cryptography in integration tests.
- Do not depend on deterministic encrypted token values.
- Use synthetic, non-sensitive document content.
- Do not modify requirements to accommodate failing tests.
