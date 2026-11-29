import StatusCodeError from "./statusCodeError";

export default class RegistrationNotFoundError extends StatusCodeError {
  constructor(registrationId: number) {
    super(
      `You don't have a Pokemon with registration ID ${registrationId} checked in with us.`,
      404,
      "REGISTRATION_NOT_FOUND",
    );
  }
}
