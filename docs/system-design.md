# System Design

## 1. Overview

This document describes the proposed evolution of the document redaction and recovery program into a persistent system accessible to external consumers.

The architecture addresses Part 3 of the assignment while preserving the core document processing capabilities implemented in Parts 1 and 2.

The proposed system prioritizes:

- Confidentiality of document content and redaction criteria.
- Controlled access to document recovery.
- Separation of document processing, persistence, and search responsibilities.
- Reuse of existing document processing engines.
- Incremental scalability based on operational requirements.

The architecture described in this document is conceptual and is not implemented as part of the current PoC.

## 2. Document Persistence Strategy

Persist the following information for each successful redaction operation:

- A unique, opaque document identifier.
- The encrypted redacted document.
- Encrypted recovery metadata.
- Matching metadata required for authorized search operations.
- Document integrity information.

Do not persist an independent copy of the original document.

The original document is processed in memory and reconstructed only when an authorized recovery operation is requested.

Persisting the redacted document removes the requirement for external consumers to retain document content for subsequent recovery operations.

Replace client-held encrypted recovery tokens with opaque identifiers referencing server-managed recovery information.

Document identifiers must not contain sensitive information or act as authorization credentials.

### 2.1 Security Considerations

The redacted document and recovery metadata must be encrypted at rest.

Access to recovery metadata and its decryption capabilities must be restricted independently from ordinary document retrieval.

Avoid persisting reconstructed original documents or including sensitive content in application logs.

The separation of stored content enables more granular access control and reduces unnecessary duplication of sensitive information.

However, access to both the redacted document and recovery metadata, together with the corresponding decryption capabilities, remains sufficient to reconstruct the original document.

### 2.2 Authentication and Authorization

All external consumers must be authenticated.

Authorization must distinguish between document redaction, retrieval, search, and recovery operations.

Use role-based permissions complemented by document-level access restrictions where applicable.

Recovery operations require explicit authorization and must be auditable.

Possession of a document identifier alone must never grant access to document content or recovery capabilities.

### 2.3 Document Identity and Lifecycle

Treat each successful redaction operation as an independent, immutable record identified by a unique opaque identifier.

Each record represents the input and output of a single redaction operation.

Sequential redaction operations produce independent records without implicit relationships.

Search results reflect the criteria actually matched during each individual operation, rather than an accumulated redaction history.

Do not infer document relationships from content equality, cryptographic hashes, or encrypted representations.

Record immutability prevents subsequent redaction operations from overwriting existing records but does not prevent authorized deletion under applicable retention policies.

Document versioning, parent-child relationships, cumulative redaction history, and lifecycle management are potential future extensions requiring additional functional requirements.

## 3. Keyword Search Strategy

### 3.1 Search Semantics

Search documents using the censorship criteria that produced actual matches during a redaction operation.

Preserve the existing match classifications:

- EXACT: the criterion matched without word boundary expansion.
- CONTAINS: the criterion required word boundary expansion.

Return matching redaction records together with their associated match classifications.

A document may contain both classifications for the same criterion.

Search operations must not expose the original removed content or require document reconstruction.

Searching by arbitrary removed content, rather than by the applied censorship criteria, is outside the initial scope.

### 3.2 Search Data Protection

Treat censorship criteria and their document associations as potentially sensitive information.

Require authentication and appropriate authorization for search operations.

For classified workloads, store censorship criteria in encrypted form and perform decryption and comparison within an authorized application boundary.

Accept the additional computational cost of searching encrypted criteria rather than introducing specialized searchable encryption mechanisms prematurely.

Apply document-level access restrictions before returning search results.

### 3.3 Incremental Search Architecture

Introduce search capabilities incrementally:

1. Validate search functionality using relational storage and plaintext synthetic criteria in controlled development environments.
2. Protect stored criteria through encryption for classified workloads.
3. Evaluate specialized indexing mechanisms and dedicated search infrastructure when measured performance requirements justify their introduction.

The initial architecture does not require a separate search database or distributed indexing infrastructure.

Future search optimizations must preserve authorization boundaries and the established search semantics.

## 4. Persistence Architecture

### 4.1 Storage Strategy

Use a single relational database as the initial authoritative storage system.

Maintain three logical entities:

| Entity | Responsibility |
|---|---|
| Redaction Record | Store the encrypted redacted document, its identifier, and integrity information. |
| Recovery Record | Store encrypted recovery metadata associated with a redaction record. |
| Keyword Association | Store protected censorship criteria and their associated match classifications. |

Each redaction record has exactly one recovery record and zero or more keyword associations.

Maintain referential integrity between these entities.

### 4.2 Transactional Consistency

Persist the redaction record, recovery record, and keyword associations within a single ACID transaction.

The operation must either persist all associated information successfully or roll back all changes.

Return the opaque document identifier only after the transaction has been successfully committed.

Search and recovery operations must not observe partially persisted redaction records.

### 4.3 Deployment Strategy

Initially deploy the application as a modular monolith backed by a single relational database.

Maintain independent component responsibilities and explicit interfaces without introducing unnecessary network boundaries.

The existing Redaction Engine and Recovery Engine remain independent of persistence, transport protocols, and deployment infrastructure.

Logical component separation does not require independent deployment.

### 4.4 Architectural Evolution

Evaluate independent storage systems, distributed processing, and dedicated search services only when measured operational requirements justify their introduction.

If search storage is eventually separated from the primary database, introduce appropriate synchronization and consistency mechanisms.

The relational database remains the authoritative source of redaction records unless a future architectural decision establishes otherwise.

## 5. External Consumer Integration

### 5.1 API Strategy

Expose application capabilities through a REST API over HTTPS.

Initially process requests synchronously, returning operation results directly to consumers.

Reuse the existing document processing engines through application services responsible for authorization, orchestration, and persistence.

### 5.2 API Operations

| Method | Endpoint | Responsibility |
|---|---|---|
| POST | /redactions | Redact and persist a document. |
| GET | /redactions/{id} | Retrieve a redacted document. |
| POST | /redactions/{id}/recover | Recover the original document. |
| POST | /redactions/search | Search by censorship criteria. |

Redaction requests contain the original document and censorship criteria. Successful responses contain the opaque record identifier, redacted document, and operation status.

Retrieval and recovery operations reference existing records through their opaque identifiers.

Search requests contain censorship criteria and pagination parameters. Search responses contain authorized record identifiers and associated match classifications.

Use POST for search requests to avoid exposing sensitive criteria through URL query parameters.

### 5.3 Access Control and Error Handling

Authenticate every external consumer and authorize each requested operation.

Enforce document-level access restrictions independently of operation-level permissions.

Use appropriate HTTP status codes and structured error responses without exposing sensitive content or internal implementation details.

Do not log original documents, recovery metadata, sensitive search criteria, or encryption secrets.

Audit sensitive operations, particularly document recovery.

## 6. Operational Considerations

### 6.1 Security

Use TLS for external communication and authenticated encryption for persisted sensitive content.

Manage encryption keys independently from stored application data using appropriate production key management mechanisms.

Restrict access to recovery metadata and its decryption capabilities.

Apply appropriate retention, deletion, backup, and access control policies.

### 6.2 Scalability

Start with synchronous processing, a modular application, and transactional relational storage.

Monitor processing latency, document sizes, memory consumption, database performance, and search costs.

Introduce asynchronous processing when document size, request volume, or processing latency justifies it.

An asynchronous extension could return an operation identifier and expose job status retrieval or completion notifications.

Evaluate dedicated search infrastructure independently when search workloads justify additional operational complexity.

Preserve the existing document processing semantics throughout these architectural changes.

## 7. Conclusion

The proposed architecture evolves the current stateless PoC into a persistent and access-controlled document processing system.

It reuses the existing Redaction Engine and Recovery Engine while introducing transactional persistence, authorized keyword search, and external API integration.

The initial architecture deliberately avoids distributed infrastructure, document versioning, and specialized search mechanisms until concrete functional or operational requirements justify their introduction.
