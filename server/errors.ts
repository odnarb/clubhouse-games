export class ApiFailure extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function requireThat(
  condition: unknown,
  status: number,
  code: string,
  message: string,
): asserts condition {
  if (!condition) throw new ApiFailure(status, code, message);
}
export const notFound = () => new ApiFailure(404, "NOT_FOUND", "That item is unavailable.");
export function text(value: unknown, label: string, min: number, max: number): string {
  requireThat(typeof value === "string", 400, "INVALID_INPUT", `${label} must be text.`);
  const result = value.trim();
  requireThat(
    result.length >= min &&
      result.length <= max &&
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(result),
    400,
    "INVALID_INPUT",
    `${label} must contain ${min}–${max} characters.`,
  );
  return result;
}
export function requestId(value: unknown): string {
  requireThat(
    typeof value === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(value),
    400,
    "INVALID_REQUEST_ID",
    "Supply a unique requestId (8–100 letters, digits, underscores or hyphens).",
  );
  return value;
}

export const validateId = (id: string) => {
  requireThat(
    typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id),
    400,
    "INVALID_ID",
    "Invalid identifier.",
  );
  return id;
};
export const bool = (v: unknown, label: string) => {
  requireThat(typeof v === "boolean", 400, "INVALID_INPUT", `${label} must be true or false.`);
  return v;
};
