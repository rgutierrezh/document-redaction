export type KeywordKind = "WORD" | "PHRASE";

export interface Keyword {
  value: string;
  kind: KeywordKind;
}

export type MatchKind = "EXACT" | "CONTAINS";

export interface Match {
  start: number;
  end: number;
  keyword: Keyword;
  kind: MatchKind;
}

export interface RedactionRegion {
  start: number;
  end: number;
  matches: Match[];
}

export interface RecoveryEntry {
  offset: number;
  originalText: string;
}

export interface RecoveryMetadata {
  redactions: RecoveryEntry[];
}

export type RedactionStatus =
  | "REDACTED"
  | "EMPTY_DOCUMENT"
  | "EMPTY_KEYWORDS"
  | "NO_MATCHES";

export interface RedactionResult {
  document: string;
  recoveryKey: string;
  status: RedactionStatus;
}

export const REDACTION_MARKER = "XXXX";
