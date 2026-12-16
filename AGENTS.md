
# Agent Instructions

## Project Objective

Implement a demonstrable document redaction and recovery
application for the Meltwater technical assignment.

Prioritize correctness, confidentiality, maintainability,
and simplicity.

## Sources of Truth

Read the following documents before implementation:

- docs/requirements.md: functional requirements and
  acceptance criteria.
- docs/design.md: architecture and implementation design.
- docs/decisions.md: accepted architectural decisions.

Treat accepted requirements and architectural decisions
as binding constraints.

If documents conflict or a material design decision is
missing, report the issue and request clarification.

## Project Structure

Preserve the agreed project structure:

    README.md
    AGENTS.md
    docs/
      requirements.md
      design.md
      decisions.md
      system-design.md
    src/
    tests/

Standard build and package configuration files are allowed.

Organize implementation files within src/ and tests/
according to the documented component architecture.

Do not introduce additional architectural layers,
documentation files, or infrastructure without approval.

## Implementation Guardrails

- Follow the documented functional module architecture.
- Use TypeScript strict mode.
- Maintain zero runtime dependencies.
- Prefer native Node.js capabilities.
- Keep domain logic independent of CLI concerns.
- Keep cryptographic operations inside the RecoveryProvider.
- Preserve deterministic behavior in pure processing modules.
- Preserve document content outside redaction regions.
- Prioritize confidentiality over readability.
- Never expose sensitive content through diagnostic errors.
- Do not implement speculative features.
- Do not implement Part 3 infrastructure.

## Agent Autonomy

The agent may independently decide:

- Internal function and variable names.
- Source file organization within approved boundaries.
- Private helper functions.
- Test fixtures and test organization.
- Routine compiler and package configuration.
- Implementation details consistent with accepted design.

The agent must request approval before:

- Changing functional requirements.
- Changing public contracts.
- Changing architectural decisions.
- Introducing runtime dependencies.
- Changing the cryptographic design.
- Expanding the assignment scope.

## Testing Requirements

Implement unit, integration, and end-to-end tests
according to the documented acceptance criteria.

Use synthetic test documents.

Execute tests rather than merely generating test code.

Do not weaken assertions, skip failing tests, or modify
requirements to make the implementation pass.

## Definition of Done

Implementation is complete when:

- All approved requirements are implemented.
- TypeScript compilation succeeds.
- All automated tests pass.
- Both CLI commands execute successfully.
- A real redaction and recovery round trip succeeds
  across independent process executions.
- The recovered document exactly matches the original.
- Known limitations and unresolved issues are reported.

## Execution Reporting

At the end of each implementation task, report:

- Implementation summary.
- Files created or modified.
- Commands actually executed.
- Compilation and test results.
- Demonstration results.
- Known limitations and unresolved issues.
- Any deviations from the approved design.

Clearly distinguish verified results from assumptions.

Never claim successful execution without executing
the corresponding commands.
