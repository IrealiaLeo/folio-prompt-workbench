const FALLBACK_MESSAGE = "发生未知错误。";
const MAX_MESSAGE_LENGTH = 500;

function normalizeMessage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const message = value.trim();
  if (!message) return null;
  return message.length > MAX_MESSAGE_LENGTH
    ? `${message.slice(0, MAX_MESSAGE_LENGTH)}…`
    : message;
}

/**
 * Tauri commands may reject with a string or a serializable object rather than
 * a JavaScript Error. Keep the useful diagnostic without rendering arbitrary
 * object fields that could contain user content.
 */
export function formatFatalErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return normalizeMessage(error.message) ?? FALLBACK_MESSAGE;
  }
  const direct = normalizeMessage(error);
  if (direct) return direct;
  if (typeof error === "object" && error !== null) {
    const record = error as Record<string, unknown>;
    for (const key of ["message", "error", "reason"] as const) {
      const message = normalizeMessage(record[key]);
      if (message) return message;
    }
  }
  return FALLBACK_MESSAGE;
}
