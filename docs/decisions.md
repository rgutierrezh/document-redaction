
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


## ADR-013 — Functional Modules and Recovery Abstraction

Status: Accepted
Date: 2026-12-16

### Context

The application requires distinct text processing,
recovery, cryptographic, and interface responsibilities.

Part 3 introduces potential persistence requirements
that are outside the current implementation scope.

### Alternatives

- Tightly coupled functional implementation.
- Class-based layered architecture.
- Modular functional architecture with an explicit
  recovery abstraction.

### Decision

Organize the application into functional modules with
explicit responsibilities.

Apply dependency inversion through a Recovery Provider
interface.

Implement only the encrypted token provider for the PoC.

### Rationale

- Maintain separation of concerns.
- Keep core document processing independently testable.
- Avoid unnecessary class hierarchies and frameworks.
- Allow future recovery persistence mechanisms without
  modifying the core engines.
- Keep the implementation proportional to the assignment.

### Consequences

- Recovery metadata must remain independent of its
  storage or serialization mechanism.
- The Document Service receives its recovery dependency
  through explicit composition.
- Recovery implementations must satisfy a common contract.
- No speculative persistence adapter is implemented.
- Future storage and search capabilities require
  additional components beyond the recovery abstraction.


## ADR-014 — UTF-16 Offsets and Half-Open Intervals

Status: Accepted
Date: 2026-12-16

### Context

Redaction replaces variable-length document regions
with a fixed-length marker.

Accurate position tracking is required for matching,
overlap resolution, replacement, and reconstruction.

### Alternatives

- UTF-8 byte offsets.
- Unicode code point offsets.
- UTF-16 code unit offsets.

### Decision

Use zero-based UTF-16 code unit offsets and half-open
intervals throughout document processing.

Distinguish original document coordinates from
redacted document coordinates.

Store redacted offsets and original text in recovery
entries.

### Rationale

- Align with native JavaScript string indexing.
- Maintain compatibility with String.slice().
- Simplify range length and overlap calculations.
- Avoid unnecessary coordinate conversions.
- Minimize recovery metadata.

### Consequences

- A Unicode character may occupy multiple code units.
- Matching and boundary detection must remain Unicode-aware.
- Original and redacted offsets are not interchangeable.
- Replacement operations must account for changes in
  document length.
- Recovery depends on accurate redacted offsets.


## ADR-015 — Separate Matching and Recovery Metadata

Status: Accepted
Date: 2026-12-16

### Context

Redaction produces information required for document
reconstruction and information potentially useful
for auditing, indexing, and search.

These responsibilities have different data requirements.

### Alternatives

- Maintain a single comprehensive metadata structure.
- Separate matching metadata from recovery metadata.

### Decision

Maintain separate matching and recovery metadata.

Include only reconstruction-related information
in the encrypted recovery token.

### Rationale

- Apply data minimization.
- Reduce recovery token size.
- Separate reconstruction from search responsibilities.
- Facilitate future indexing capabilities.
- Avoid coupling recovery to matching classifications.

### Consequences

- Recovery tokens do not retain matched keywords
  or match classifications.
- Future search capabilities must consume matching
  metadata before it is discarded.
- Matching metadata requires independent protection
  when persisted.
- No matching metadata persistence is implemented
  in the PoC.


## ADR-016 — Independent Regular Expression Matching

Status: Accepted
Date: 2026-12-16

### Context

The redaction engine must support case-insensitive
substring matching, Unicode characters, flexible
phrase whitespace, and overlapping occurrences.

### Alternatives

- Independent literal searches using string operations.
- Independent regular expressions.
- Multi-pattern matching algorithms such as Aho-Corasick.

### Decision

Use an independent regular expression for each unique
keyword or phrase.

Escape user-provided metacharacters and explicitly
support overlapping match detection.

Keep word boundary expansion separate from initial
match detection.

### Rationale

- Balance implementation simplicity and efficiency.
- Leverage native JavaScript matching capabilities.
- Support flexible phrase matching.
- Preserve original document coordinates.
- Avoid premature optimization.

### Consequences

- The document may be scanned multiple times.
- Regular expression construction requires careful
  handling of user-provided input.
- Overlapping occurrences require explicit handling.
- Large keyword sets may benefit from alternative
  matching algorithms in future implementations.


## ADR-017 — Versioned Recovery Token Format

Status: Accepted
Date: 2026-12-16

### Context

Recovery tokens must transport encrypted metadata
and the parameters required for authenticated
decryption as a portable string.

### Alternatives

- Custom binary serialization.
- JSON-based token envelope.
- Dot-separated Base64URL-encoded components.

### Decision

Use a versioned, dot-separated token format containing
the nonce, ciphertext, and authentication tag.

Use AES-256-GCM with a 12-byte random nonce and
a 16-byte authentication tag.

Serialize recovery metadata as JSON.

Authenticate the format version and redacted document
through AAD.

### Rationale

- Provide a compact and portable representation.
- Leverage native Node.js capabilities.
- Avoid unnecessary serialization dependencies.
- Support explicit token format versioning.
- Maintain compatibility with command-line usage.

### Consequences

- Token parsing must validate component structure
  and encoding.
- Unsupported format versions must be rejected.
- Base64URL encoding increases binary payload size.
- Nonce reuse under the same encryption key must
  be avoided.
- Future format changes require explicit version handling.


## ADR-018 — Configurable Encryption Secret

Status: Accepted
Date: 2026-12-16

### Context

The application must support independent evaluation
without requiring external secret management services.

Authenticated encryption requires a consistent
encryption secret across program executions.

### Alternatives

- Hardcoded encryption secret only.
- Mandatory externally configured encryption secret.
- Configurable encryption secret with a demonstration
  fallback.
- External secret management service.

### Decision

Accept a Base64URL-encoded 32-byte encryption key
through the REDACTION_SECRET environment variable.

Provide a fixed demonstration secret when no external
secret is configured.

Emit a security warning when using the demonstration
secret.

Reject invalid explicitly configured secrets.

### Rationale

- Simplify independent evaluation.
- Support recovery across program executions.
- Allow externally supplied encryption keys.
- Avoid unnecessary infrastructure.
- Make demonstration security limitations explicit.

### Consequences

- The application can run without additional setup.
- Recovery requires the same encryption secret.
- The demonstration secret provides no meaningful
  protection against parties who know it.
- Production deployments must provide securely
  managed encryption keys.
- Secret rotation and key lifecycle management remain
  outside the PoC scope.


## ADR-019 — Native CLI and Development Toolchain

Status: Accepted
Date: 2026-12-16

### Context

The application must be independently executable,
easy to evaluate, and maintainable without unnecessary
runtime dependencies.

### Alternatives

- Third-party CLI and testing frameworks.
- Native Node.js capabilities.

### Decision

Use Node.js native capabilities for command-line
argument parsing, file operations, cryptography,
and automated testing.

Support inline or file-based document input and recovery keys.

Use human-readable output by default and retain JSON output
through an explicit --json option.

Allow the CLI to write resulting documents and recovery keys
directly to files without external extraction scripts.

Use TypeScript with strict mode and ESM.

### Rationale

- Minimize dependency footprint.
- Support multiline documents.
- Preserve document content through exact file output and
  optional JSON serialization.
- Enable programmatic consumption of results.
- Simplify installation and evaluation.
- Offer file-based options to avoid exposing documents and
  recovery tokens in process arguments.

### Consequences

- CLI argument validation must be implemented explicitly.
- Consumers can perform a complete roundtrip using direct
  document and recovery-key file outputs.
- Inline text and recovery keys may be exposed through
  process inspection and shell history. Recommend --input
  and --key-file for sensitive content. Keyword arguments
  remain visible even when populated from a file.
- Conflicting document/key input options must be rejected.
- Input files and output results may contain sensitive
  information and must be handled accordingly.
- The CLI is not an access-controlled production service.


## ADR-020 — Unicode-Consistent Keyword Deduplication

Status: Accepted
Date: 2026-12-16

### Context

The initial implementation used lowercase string
transformations to deduplicate redaction criteria.

Code review identified that JavaScript lowercase
transformations and Unicode-aware case-insensitive
regular expressions have different equivalence
semantics.

This could incorrectly discard distinct criteria
and leave sensitive content unredacted.

Regression tests reproduced the issue.

### Alternatives

- Lowercase-based hash deduplication.
- Case-sensitive literal deduplication.
- Unicode-aware regular expression comparisons.

### Decision

Deduplicate normalized criteria using escaped,
full-string regular expressions with the iu flags.

Preserve the first equivalent criterion.

### Rationale

- Maintain consistency with redaction matching.
- Prevent incorrect elimination of distinct criteria.
- Prioritize confidentiality over performance.
- Avoid additional runtime dependencies.

### Consequences

- Deduplication requires pairwise comparisons.
- Worst-case processing cost increases with the
  number and length of criteria.
- Unicode equivalence follows native JavaScript
  regular expression semantics.

### AI Assistance

The AI-assisted code review identified the Unicode
equivalence mismatch and proposed regression cases
and an alternative deduplication strategy.

The corrective implementation was delegated to
the coding agent and verified through regression
tests and end-to-end execution.

---
## ADR-021 — Persistent Recovery Without Original Document Duplication

Status: Accepted — Proposed System Architecture
Date: 2026-12-17

### Context

The PoC uses stateless encrypted recovery tokens containing the information required to reconstruct original documents.

A persistent system can retain recovery information internally and expose opaque identifiers to external consumers.

### Alternatives

- Persist the complete encrypted original document alongside the redacted document.
- Persist the encrypted redacted document and encrypted recovery metadata.
- Continue using client-held encrypted recovery tokens.

### Decision

Persist the encrypted redacted document and encrypted recovery metadata without storing an independent copy of the original document.

Use opaque identifiers to reference persistent recovery information.

Reuse the existing Recovery Engine to reconstruct original documents following successful authentication and authorization.

### Rationale

- Avoid unnecessary duplication of sensitive document content.
- Reuse existing document reconstruction capabilities.
- Remove client responsibility for retaining redacted documents and encrypted recovery tokens.
- Enable centralized access control and recovery auditing.
- Support independent restrictions on document retrieval and recovery.

### Consequences

- Recovery requires access to both persisted document content and recovery metadata.
- The system requires persistent storage and encryption key management.
- Recovery availability depends on server-side infrastructure.
- Compromise of both stored components and their decryption capabilities may expose the original document.
- External consumers must authenticate and possess appropriate authorization.

## ADR-022 — Independent Redaction Records

Status: Accepted — Proposed System Architecture
Date: 2026-12-17

### Context

The system must persist redaction operations and support document retrieval, recovery, and keyword-based search.

Document versioning introduces additional requirements concerning identity, concurrency, historical search, recovery chains, and lifecycle management.

These requirements are not established by the current assignment.

### Alternatives

- Independent immutable redaction records.
- Explicit document versioning.
- Automatic document correlation through content fingerprints.

### Decision

Persist each redaction operation as an independent immutable record.

Do not implement document versioning or infer relationships between records.

### Rationale

- Preserve the existing independent operation semantics.
- Avoid introducing unsupported functional requirements.
- Maintain a straightforward persistence and search model.
- Allow incremental architectural evolution.
- Avoid confusing content equality with document identity.

### Consequences

- Sequential redactions produce separate records.
- Search results are specific to individual redaction operations.
- Recovery reconstructs the input of the corresponding operation.
- Consumers remain responsible for tracking relationships between sequential operations.
- Future versioning requires explicit document relationships and additional lifecycle rules.

## ADR-023 — Criterion-Based Search with Incremental Optimization

Status: Accepted — Proposed System Architecture
Date: 2026-12-17

### Context

The redaction engine retains matching metadata containing the censorship criterion and its match classification.

This information enables document discovery without reconstructing original document content.

However, censorship criteria may themselves contain sensitive information.

### Alternatives

- Plaintext relational keyword indexing.
- Encrypted criteria with application-level comparison.
- Specialized searchable indexes.
- Dedicated external search infrastructure.

### Decision

Search by censorship criteria that produced actual matches and preserve their EXACT and CONTAINS classifications.

Use encrypted criteria for classified workloads.

Accept application-level decryption and comparison costs until operational requirements justify further optimization.

### Rationale

- Reuse existing matching metadata.
- Preserve established redaction semantics.
- Avoid exposing original removed content.
- Protect sensitive censorship criteria.
- Avoid premature architectural complexity.

### Consequences

- Searching encrypted criteria introduces additional computational cost.
- Search efficiency may decrease as the dataset grows.
- Specialized indexing remains a potential future optimization.
- Search authorization must be enforced independently from recovery authorization.

## ADR-024 — Transactional Persistence and Modular Deployment

Status: Accepted — Proposed System Architecture
Date: 2026-12-17

### Context

Persistent redaction operations produce document content, recovery metadata, and searchable keyword associations.

These elements must remain consistent to support reliable document retrieval, recovery, and search.

The existing component architecture allows independent evolution without requiring distributed deployment.

### Alternatives

- Single relational database with ACID transactions.
- Independent storage systems with eventual consistency.
- Distributed services with coordinated persistence.

### Decision

Use a single relational database and persist all redaction-related information within one ACID transaction.

Initially deploy the application as a modular monolith while preserving explicit component boundaries.

### Rationale

- Guarantee atomic persistence of redaction records.
- Prevent incomplete recovery information and search associations.
- Minimize operational complexity.
- Reuse existing modular components.
- Allow incremental architectural evolution.

### Consequences

- Initial persistence operations share a transactional boundary.
- Components can evolve independently at the code level.
- Independent deployment and storage scaling remain future options.
- Distributed consistency mechanisms are not required initially.
- Future infrastructure separation requires explicit consistency and synchronization decisions.

## ADR-025 — Synchronous REST API Integration

Status: Accepted — Proposed System Architecture
Date: 2026-12-17

### Context

External consumers require access to document redaction, retrieval, recovery, and keyword search capabilities.

The existing processing engines support synchronous in-memory execution.

### Alternatives

- Synchronous REST API.
- Asynchronous job-based API.
- Event-driven consumer integration.

### Decision

Expose application capabilities through a synchronous REST API over HTTPS.

Enforce authentication, operation-level authorization, and document-level access restrictions.

Introduce asynchronous processing and completion notifications only when operational requirements justify them.

### Rationale

- Provide a straightforward integration contract.
- Reuse existing processing capabilities.
- Minimize initial infrastructure requirements.
- Preserve incremental architectural evolution.

### Consequences

- Initial request latency includes document processing and persistence.
- Large documents may require future asynchronous processing.
- Authentication, authorization, and auditing become application-level responsibilities.
- Future asynchronous integration requires explicit job lifecycle and notification semantics.
