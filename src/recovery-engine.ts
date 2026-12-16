import { REDACTION_MARKER } from "./domain.js";
import type { RecoveryMetadata } from "./domain.js";
import { ApplicationError } from "./errors.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateRecoveryMetadata(document: string, metadata: unknown): asserts metadata is RecoveryMetadata {
  function invalid(): never {
    throw new ApplicationError("INVALID_RECOVERY_METADATA", "Recovery metadata is invalid for the provided document.");
  }
  if (!isRecord(metadata) || !Array.isArray(metadata.redactions)) invalid();
  let previousEnd = 0;
  for (const entry of metadata.redactions) {
    if (!isRecord(entry)) invalid();
    const { offset, originalText } = entry;
    if (typeof offset !== "number" || !Number.isSafeInteger(offset) || offset < previousEnd ||
        offset > document.length - REDACTION_MARKER.length ||
        typeof originalText !== "string" || originalText.length === 0 ||
        document.slice(offset, offset + REDACTION_MARKER.length) !== REDACTION_MARKER) invalid();
    previousEnd = offset + REDACTION_MARKER.length;
  }
}

export function recoverDocument(document: string, metadata: RecoveryMetadata): string {
  // Validate the complete collection before constructing any recovered content.
  validateRecoveryMetadata(document, metadata);
  const fragments: string[] = [];
  let cursor = 0;
  for (const entry of metadata.redactions) {
    fragments.push(document.slice(cursor, entry.offset), entry.originalText);
    cursor = entry.offset + REDACTION_MARKER.length;
  }
  fragments.push(document.slice(cursor));
  return fragments.join("");
}
