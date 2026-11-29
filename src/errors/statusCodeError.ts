import type { ErrorCode } from "./errorCodes";

export default class StatusCodeError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: ErrorCode,
  ) {
    super(message);
  }
}
