import { QueryFailedError } from "typeorm";

type SqliteErrorCode =
  "SQLITE_CONSTRAINT_PRIMARYKEY" | "SQLITE_CONSTRAINT_TRIGGER";

export const isSqliteError = (err: unknown, code: SqliteErrorCode): boolean =>
  err instanceof QueryFailedError &&
  (err.driverError as { code?: string }).code === code;
