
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
