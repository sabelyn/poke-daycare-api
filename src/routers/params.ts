import { PokemonOutOfRangeError, StatusCodeError } from "../errors";

const MAX_STEPS = 1_000_000;

const parseWholeNumber = (value: string): number | null => {
  const parsed = /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) ? parsed : null;
};

export const parseSpeciesId = (value: string | number): string | number => {
  if (typeof value === "number" || /^\d+$/.test(value)) {
    const id = Number(value);
    if (!Number.isInteger(id) || id < 1 || id > 251) {
      throw new PokemonOutOfRangeError(id);
    }
    return id;
  }

  const name = value.toLowerCase();
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    throw new StatusCodeError("Invalid Pokemon name or ID.", 400);
  }
  return name;
};

export const parseRegistrationId = (value: string): number => {
  const id = parseWholeNumber(value);
  if (id === null || id < 1) {
    throw new StatusCodeError("Invalid Pokemon registration ID.", 400);
  }
  return id;
};

export const parseStepCount = (value: string): number => {
  const steps = parseWholeNumber(value);
  if (steps === null || steps > MAX_STEPS) {
    throw new StatusCodeError(
      `Step count must be a whole number between 0 and ${MAX_STEPS}.`,
      400,
    );
  }
  return steps;
};
