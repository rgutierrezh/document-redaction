import type { RedactionResult, RedactionStatus } from "./domain.js";
import type { RecoveryProvider } from "./recovery-provider.js";
import { parseKeywords } from "./keyword-parser.js";
import { redactDocument } from "./redaction-engine.js";
import { recoverDocument } from "./recovery-engine.js";

export interface DocumentService {
  redact(document: string, keywordInput: string): Promise<RedactionResult>;
  unredact(document: string, recoveryKey: string): Promise<string>;
}

export function createDocumentService(recoveryProvider: RecoveryProvider): DocumentService {
  return {
    async redact(document, keywordInput) {
      const keywords = parseKeywords(keywordInput);
      const result = document.length > 0 && keywords.length > 0
        ? redactDocument(document, keywords)
        : { document, metadata: { redactions: [] } };
      const status: RedactionStatus = document.length === 0 ? "EMPTY_DOCUMENT"
        : keywords.length === 0 ? "EMPTY_KEYWORDS"
        : result.metadata.redactions.length === 0 ? "NO_MATCHES" : "REDACTED";
      const recoveryKey = await recoveryProvider.createKey(result.document, result.metadata);
      return { document: result.document, recoveryKey, status };
    },
    async unredact(document, recoveryKey) {
      const metadata = await recoveryProvider.resolveKey(document, recoveryKey);
      return recoverDocument(document, metadata);
    },
  };
}
