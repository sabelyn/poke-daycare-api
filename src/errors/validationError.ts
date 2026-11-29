import type { ZodError } from "zod";
import StatusCodeError from "./statusCodeError";

export default class ValidationError extends StatusCodeError {
  constructor(error: ZodError) {
    const message = error.issues
      .map(({ path, message }) =>
        path.length > 0 ? `${path.join(".")}: ${message}` : message,
      )
      .join("; ");
    super(message, 400, "VALIDATION_ERROR");
  }
}
