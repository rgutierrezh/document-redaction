
## ADR-001 — Whole-Word Redaction with Substring Matching

Status: Accepted
Date: 2026-12-16

### Context

Partial redaction of a word may expose enough information
to infer its original content.

### Alternatives

- Exact whole-word matching.
- Substring matching with partial-word redaction.
- Substring matching with whole-word redaction.

### Decision

Use case-insensitive substring matching and redact the
entire matched word.

Define a word as a sequence of alphanumeric characters.

Preserve punctuation and delimiters outside the matched word.

Internally distinguish between EXACT and CONTAINS matches.

### Rationale

Prioritize confidentiality over readability. Preventing
unintended disclosure is more important than minimizing
the amount of redacted content.

### Consequences

- Increased potential for false-positive matches.
- Partial words are not exposed through redaction.
- Word boundaries must be consistently applied.
- Match classification supports future auditing and search.


## ADR-002 — Phrase Matching with Boundary Expansion

Status: Accepted
Date: 2026-12-16

### Context

Exact phrase matching may fail to censor sensitive content
when the phrase is embedded within larger words or contains
variations in whitespace.

### Alternatives

- Exact phrase matching.
- Phrase substring matching with partial-word redaction.
- Phrase substring matching with whole-word redaction.
- Independent containment matching for each word in a phrase.

### Decision

Use case-insensitive containment matching for the entire
phrase and expand the redaction region to the boundaries
of the affected words.

Allow one or more whitespace characters between the words
of a phrase.

Preserve punctuation and delimiters outside the resulting
redaction region.

Internally distinguish between EXACT and CONTAINS matches.

### Rationale

Maintain consistency with the confidentiality-first
principle established in ADR-001.

Support whitespace variations without introducing
independent containment matching for every word in a phrase.

### Consequences

- Phrases embedded within larger words are censored.
- Whitespace variations do not prevent phrase matching.
- Some non-sensitive characters may also be redacted.
- Containment within intermediate words is not supported.


## ADR-003 — Merge Overlapping Redaction Regions

Status: Accepted
Date: 2026-12-16

### Context

Multiple keywords and phrases may match overlapping
regions of the original document.

Sequential replacement may invalidate subsequent matches
and leave sensitive content partially exposed.

### Alternatives

- Process matches in keyword input order.
- Prioritize longer matches.
- Prioritize the first match in the document.
- Merge overlapping redaction regions.

### Decision

Identify matches against the original document before
performing replacements.

Merge overlapping regions into a single redaction region.

Replace each resulting region with the literal string XXXX.

Preserve all associated keywords and match classifications
internally.

Keep non-overlapping regions separate.

### Rationale

Ensure that all detected sensitive content is censored,
regardless of keyword input order or overlapping matches.

Prioritize confidentiality over readability while preserving
the metadata required for future search capabilities.

### Consequences

- Redaction output is independent of keyword input order.
- A single redaction region may represent multiple matches.
- Match metadata must support multiple associated keywords.
- Recovery must restore the entire merged region.
- Overlapping regions must be resolved before replacement.


## ADR-006 — Preserve the Literal Redaction Marker

Status: Accepted
Date: 2026-12-16

### Context

Original documents may already contain occurrences of XXXX,
making them visually indistinguishable from generated
redaction markers.

### Alternatives

- Append unique identifiers to generated redaction markers.
- Preserve the literal XXXX marker and distinguish redacted
  regions through recovery metadata.

### Decision

Use XXXX as the only redaction marker and rely on recovery
metadata to identify generated redaction regions.

### Rationale

Comply with the original assignment without modifying
the required output format.

Preserve existing document content and support accurate
unredaction without introducing additional visible markers.

### Consequences

- Generated and pre-existing markers are visually identical.
- Recovery metadata must identify actual redaction regions.
- Unredaction cannot rely solely on searching for XXXX.


## ADR-007 — Stateless Encrypted Recovery Token

Status: Accepted
Date: 2026-12-16

### Context

Unredaction requires retaining the original censored
content and the metadata necessary to reconstruct
the original document.

The solution must be portable and easy to demonstrate
in an independent evaluation environment.

Recovery metadata contains sensitive information and
must not be exposed through an unprotected token.

### Alternatives

- Persistent storage with an opaque recovery identifier.
- In-memory storage with an opaque recovery identifier.
- Self-contained recovery token without encryption.
- Self-contained recovery token with authenticated
  encryption.

### Decision

Use a self-contained recovery token protected with
AES-GCM authenticated encryption.

Use a reproducible demonstration secret for the PoC.

Do not introduce a database or per-document persistent
state for Parts 1 and 2.

Keep the redaction engine independent of the recovery
token representation and encryption mechanism.

### Rationale

- Minimize external dependencies and deployment complexity.
- Facilitate portability and independent evaluation.
- Protect sensitive recovery metadata.
- Detect unauthorized token modifications when the
  encryption secret remains confidential.
- Support recovery across program executions.
- Maintain separation between redaction and recovery
  responsibilities.

### Consequences

- Recovery token size grows with the amount of redacted
  content and associated metadata.
- Recovery requires access to the same encryption secret.
- Loss of the recovery token prevents unredaction.
- Individual token revocation is not supported without
  introducing additional state.
- A unique nonce must be used for each encryption operation
  under the same encryption key.
- The demonstration secret is not suitable for production.
- Production confidentiality requires secure key management.
- Persistent storage and search capabilities remain part
  of the proposed system design for Part 3.


## ADR-008 — Document Integrity through AES-GCM AAD

Status: Accepted
Date: 2026-12-16

### Context

Unredaction must verify both recovery token integrity
and its association with the provided redacted document.

ADR-007 establishes AES-GCM as the authenticated
encryption mechanism for recovery tokens.

### Alternatives

- Store a SHA-256 hash of the redacted document inside
  the encrypted recovery token.
- Use the redacted document as Additional Authenticated
  Data (AAD) during AES-GCM encryption and decryption.

### Decision

Use the exact redacted document content as Additional
Authenticated Data (AAD).

Reject unredaction when authenticated decryption fails.

### Rationale

- Leverage native authenticated encryption capabilities.
- Avoid introducing a separate document hashing mechanism.
- Bind recovery metadata to the redacted document content.
- Reduce implementation complexity and redundant metadata.

### Consequences

- Any modification to the redacted document causes
  authentication to fail.
- Document content must be encoded consistently during
  encryption and decryption.
- Token corruption, an incorrect secret, and document
  modifications may produce the same authentication error.
- Identical redacted documents cannot be distinguished
  by their content alone.
- Security guarantees depend on proper secret management.

### AI Assistance

The initial approach considered storing a SHA-256 hash
of the redacted document within the recovery token.

During an AI-assisted architectural review, ChatGPT
suggested using AES-GCM Additional Authenticated Data
as an alternative.

The author evaluated and accepted this alternative based
on its security properties, reduced implementation
complexity, and alignment with the existing architecture.


## ADR-009 — Independent Redaction Operations

Status: Accepted
Date: 2026-12-16

### Context

A previously redacted document may require additional
redaction operations.

### Alternatives

- Maintain a centralized redaction history.
- Maintain a chain of dependent recovery tokens.
- Treat each redaction operation as independent.

### Decision

Treat each redaction operation as independent without
maintaining a document history or linking recovery tokens.

### Rationale

- Preserve the stateless architecture.
- Avoid unnecessary version management.
- Reuse existing redaction and unredaction capabilities.
- Maintain a consistent recovery contract.

### Consequences

- Consumers are responsible for retaining recovery keys
  and their corresponding operation order.
- Full reconstruction requires applying recovery keys
  in reverse operation order.
- Losing a required recovery key may prevent complete
  reconstruction of the original document.


## ADR-010 — In-Memory Document Processing

Status: Accepted
Date: 2026-12-16

### Context

The assignment does not specify document size,
throughput, or scalability requirements.

Supporting large documents through streaming would
introduce additional complexity in matching, boundary
detection, overlap resolution, and recovery.

### Alternatives

- Process the entire document in memory.
- Process documents incrementally using streaming.
- Implement distributed document processing.

### Decision

Process the entire document in memory for Parts 1 and 2.

Exclude streaming and distributed processing from
the implementation scope.

Address scalability considerations in Part 3.

### Rationale

- Avoid premature optimization.
- Reduce implementation and testing complexity.
- Prioritize correctness and maintainability.
- Keep the implementation proportional to the
  assignment requirements.

### Consequences

- Maximum document size depends on available memory.
- Memory consumption grows with document size and
  recovery metadata.
- Large-scale processing may require architectural
  changes beyond the PoC.


## ADR-011 — Command-Line Interface

Status: Accepted
Date: 2026-12-16

### Context

The assignment requires a demonstrable program but
does not prescribe a specific user interface or
communication protocol.

### Alternatives

- Command-line interface.
- REST API.
- Web-based user interface.

### Decision

Provide a command-line interface for redaction and
unredaction operations.

Exclude HTTP servers and graphical user interfaces
from the implementation scope.

### Rationale

- Minimize unnecessary dependencies.
- Simplify installation and independent evaluation.
- Focus implementation effort on core functionality.
- Avoid introducing unrelated infrastructure.
- Facilitate reproducible demonstrations.

### Consequences

- Consumers interact with the program through a terminal.
- No graphical interface or network API is provided.
- Core functionality should remain independent of
  the command-line interface.
- External consumer integration will be addressed
  conceptually in Part 3.


## ADR-012 — Node.js and TypeScript Technology Stack

Status: Accepted
Date: 2026-12-16

### Context

The assignment requires a portable, demonstrable program
with text processing and authenticated encryption
capabilities.

### Alternatives

- Java with native JDK capabilities.
- Node.js with TypeScript.

### Decision

Use Node.js and TypeScript without application frameworks.

Prefer native runtime capabilities over third-party
runtime dependencies.

### Rationale

- Align with Meltwater's technology stack.
- Leverage the author's professional experience.
- Benefit from static type checking.
- Use native cryptographic capabilities.
- Minimize deployment and installation complexity.

### Consequences

- The execution environment requires Node.js.
- TypeScript tooling is required during development.
- Runtime and development dependencies must be managed
  explicitly.
