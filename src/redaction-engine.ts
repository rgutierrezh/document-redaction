import { REDACTION_MARKER } from "./domain.js";
import type { Keyword, Match, RedactionRegion, RecoveryMetadata } from "./domain.js";

interface DetectedMatch {
  start: number;
  end: number;
  keyword: Keyword;
}

const escapeLiteral = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const isAlphanumeric = (value: string): boolean => /[\p{L}\p{N}]/u.test(value);

export function detectMatches(document: string, keywords: readonly Keyword[]): DetectedMatch[] {
  const matches: DetectedMatch[] = [];
  for (const keyword of keywords) {
    const pattern = keyword.kind === "PHRASE"
      ? keyword.value.split(/\s+/u).map(escapeLiteral).join("\\s+")
      : escapeLiteral(keyword.value);
    // A zero-width lookahead finds overlapping occurrences; /u advances by code point.
    const expression = new RegExp(`(?=(${pattern}))`, "giu");
    for (const match of document.matchAll(expression)) {
      const text = match[1]!;
      matches.push({ start: match.index, end: match.index + text.length, keyword });
    }
  }
  return matches;
}

function previousCodePointStart(document: string, offset: number): number {
  const last = document.charCodeAt(offset - 1);
  const preceding = document.charCodeAt(offset - 2);
  return last >= 0xdc00 && last <= 0xdfff && preceding >= 0xd800 && preceding <= 0xdbff
    ? offset - 2 : offset - 1;
}

export function expandMatch(document: string, match: DetectedMatch): Match {
  let { start, end } = match;
  while (start > 0) {
    const previous = previousCodePointStart(document, start);
    if (!isAlphanumeric(document.slice(previous, start))) break;
    start = previous;
  }
  while (end < document.length) {
    const character = String.fromCodePoint(document.codePointAt(end)!);
    if (!isAlphanumeric(character)) break;
    end += character.length;
  }
  return { start, end, keyword: match.keyword, kind: start === match.start && end === match.end ? "EXACT" : "CONTAINS" };
}

export function mergeOverlaps(matches: readonly Match[]): RedactionRegion[] {
  const sorted = [...matches].sort((a, b) => a.start - b.start || a.end - b.end);
  const regions: RedactionRegion[] = [];
  for (const match of sorted) {
    const current = regions.at(-1);
    if (current !== undefined && match.start < current.end) {
      current.end = Math.max(current.end, match.end);
      current.matches.push(match);
    } else {
      regions.push({ start: match.start, end: match.end, matches: [match] });
    }
  }
  return regions;
}

export function buildRedactedDocument(document: string, regions: readonly RedactionRegion[]): {
  document: string;
  metadata: RecoveryMetadata;
} {
  let cursor = 0;
  let outputLength = 0;
  const fragments: string[] = [];
  const metadata: RecoveryMetadata = { redactions: [] };
  for (const region of regions) {
    const unchanged = document.slice(cursor, region.start);
    fragments.push(unchanged);
    outputLength += unchanged.length;
    metadata.redactions.push({ offset: outputLength, originalText: document.slice(region.start, region.end) });
    fragments.push(REDACTION_MARKER);
    outputLength += REDACTION_MARKER.length;
    cursor = region.end;
  }
  fragments.push(document.slice(cursor));
  return { document: fragments.join(""), metadata };
}

export function redactDocument(document: string, keywords: readonly Keyword[]) {
  const matches = detectMatches(document, keywords).map((match) => expandMatch(document, match));
  const regions = mergeOverlaps(matches);
  return { ...buildRedactedDocument(document, regions), regions };
}
