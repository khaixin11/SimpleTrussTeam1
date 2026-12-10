export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getErrorStatus(err: unknown, fallback = 500): number {
  return err instanceof ApiError ? err.status : fallback;
}
