import type { RequestHandler } from "express";
import type { ErrorCode } from "../../src/errors";
import { errorResponse } from "../../src/openapi/errors";
import operations from "../../src/openapi/operations";
import type { z } from "../../src/openapi/zod";

type JsonContent = { schema: z.ZodType; examples?: Record<string, unknown> };

const findOperation = (method: string, path: string) =>
  operations.find(
    op =>
      op.method === method.toLowerCase() &&
      new RegExp(`^${op.path.replace(/\{\w+\}/g, "[^/]+")}/?$`).test(path),
  );

const findViolation = (
  method: string,
  path: string,
  status: number,
  body: unknown,
): string | null => {
  const operation = findOperation(method, path);
  const response = operation?.responses[status];
  if (!operation) {
    const code: ErrorCode = "NOT_FOUND";
    const result = errorResponse.safeParse(body);
    return status === 404 && result.data?.error.code === code
      ? null
      : "isn't documented";
  }
  if (!response || !("content" in response) || !response.content) {
    return "isn't a documented status";
  }

  const { schema, examples } = response.content[
    "application/json"
  ] as JsonContent;
  const result = schema.safeParse(body);
  if (!result.success) {
    return `doesn't match its schema: ${result.error.message}`;
  }
  if (status >= 400) {
    const { code } = errorResponse.parse(body).error;
    return examples && code in examples ? null : `doesn't document ${code}`;
  }
  return null;
};

export const recordSpecViolations =
  (violations: string[]): RequestHandler =>
  (req, res, next) => {
    const { method, path } = req;
    const sendJson = res.json.bind(res);
    res.json = body => {
      const sent = JSON.parse(JSON.stringify(body));
      const violation = findViolation(method, path, res.statusCode, sent);
      if (violation) {
        violations.push(`${method} ${path} ${res.statusCode} ${violation}`);
      }
      return sendJson(body);
    };
    next();
  };
