import type { Keyword, KeywordKind } from "./domain.js";
import { ApplicationError } from "./errors.js";

const quotePairs = new Map([
  ['"', '"'], ["'", "'"], ["“", "”"], ["‘", "’"],
]);
const isSeparator = (character: string): boolean => /[\s,]/u.test(character);
const escapeLiteral = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

export function parseKeywords(input: string): Keyword[] {
  let state: "BETWEEN_TOKENS" | "UNQUOTED" | "QUOTED" = "BETWEEN_TOKENS";
  let value = "";
  let closingQuote = "";
  const keywords: Keyword[] = [];
  const seen: RegExp[] = [];

  function append(kind: KeywordKind): void {
    const normalized = kind === "PHRASE" ? value.trim().replace(/\s+/gu, " ") : value;
    // Use the engine's /iu equivalence; lowercasing can merge distinct criteria.
    if (normalized !== "" && !seen.some((expression) => expression.test(normalized))) {
      keywords.push({ value: normalized, kind });
      seen.push(new RegExp(`^(?:${escapeLiteral(normalized)})$`, "iu"));
    }
    value = "";
  }

  for (let index = 0; index < input.length; index++) {
    const character = input[index]!;
    if (state === "BETWEEN_TOKENS") {
      if (isSeparator(character)) continue;
      const closer = quotePairs.get(character);
      if (closer !== undefined) {
        closingQuote = closer;
        state = "QUOTED";
      } else {
        value = character;
        state = "UNQUOTED";
      }
    } else if (state === "UNQUOTED") {
      if (isSeparator(character)) {
        append("WORD");
        state = "BETWEEN_TOKENS";
      } else {
        value += character;
      }
    } else if (character === closingQuote) {
      const next = input[index + 1];
      if (next !== undefined && !isSeparator(next)) {
        throw new ApplicationError("INVALID_KEYWORD_INPUT", "A quoted phrase must be followed by a separator or end of input.");
      }
      append("PHRASE");
      state = "BETWEEN_TOKENS";
    } else {
      value += character;
    }
  }

  if (state === "QUOTED") {
    throw new ApplicationError("INVALID_KEYWORD_INPUT", "Keyword input contains an unclosed quoted phrase.");
  }
  if (state === "UNQUOTED") append("WORD");
  return keywords;
}
