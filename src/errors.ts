export type ErrorCode =
  | "INVALID_KEYWORD_INPUT"
  | "INVALID_SECRET"
  | "INVALID_RECOVERY_TOKEN"
  | "UNSUPPORTED_TOKEN_VERSION"
  | "AUTHENTICATION_FAILED"
  | "INVALID_RECOVERY_METADATA"
  | "INVALID_ARGUMENTS";

export class ApplicationError extends Error {
  constructor(public readonly code: ErrorCode, message: string) {
    super(message);
    this.name = "ApplicationError";
  }
}
