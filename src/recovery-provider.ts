import type { RecoveryMetadata } from "./domain.js";

export interface RecoveryProvider {
  createKey(document: string, metadata: RecoveryMetadata): Promise<string>;
  resolveKey(document: string, recoveryKey: string): Promise<RecoveryMetadata>;
}
