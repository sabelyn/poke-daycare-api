import { isAxiosError } from "axios";
import type { Request, Response, NextFunction } from "express";
import type { ErrorCode } from "../errors";
import { StatusCodeError, UnauthorizedError } from "../errors";

type ErrorInfo = { status: number; code: ErrorCode; message: string };

const getErrorInfo = (error: Error): ErrorInfo => {
  if (error instanceof StatusCodeError) {
    const { status, code, message } = error;
    return { status, code, message };
  }

  const status =
    !isAxiosError(error) && "status" in error ? Number(error.status) : 500;
  if (status >= 400 && status < 500) {
    return "type" in error && error.type === "entity.parse.failed"
      ? {
          status,
          code: "INVALID_JSON",
          message: "The request body isn't valid JSON.",
        }
      : { status, code: "INVALID_REQUEST", message: error.message };
  }

  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "Sorry, something is broken on our end! Woopsy-doodle!",
  };
};

const errorMiddleware = (
  error: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (res.headersSent) {
    return next(error);
  }

  const { status, code, message } = getErrorInfo(error);
  if (status >= 500) {
    console.error(error);
  }
  if (error instanceof UnauthorizedError) {
    res.set(
      "WWW-Authenticate",
      'Basic realm="Pokemon Daycare", charset="UTF-8"',
    );
  }

  res.status(status).json({ error: { code, message } });
};

export default errorMiddleware;
