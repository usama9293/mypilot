export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

const SAFE_MODEL_NAME_REGEX = /^[a-zA-Z0-9._:/-]{1,100}$/;

export type AiErrorCode =
  | "missing_api_key"
  | "auth_error"
  | "model_unavailable"
  | "rate_limited"
  | "timeout"
  | "bad_request"
  | "upstream_error"
  | "unknown";

export type MappedAiError = {
  status: number;
  code: AiErrorCode;
  message: string;
};

export function getGeminiModelName(
  overrideModel?: string | null
): string {
  const raw =
    overrideModel !== undefined ? overrideModel : process.env.GEMINI_MODEL;
  const trimmed = raw?.trim();

  if (trimmed && SAFE_MODEL_NAME_REGEX.test(trimmed)) {
    return trimmed;
  }

  return DEFAULT_GEMINI_MODEL;
}

function extractNumericStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") {
    return null;
  }

  const record = error as Record<string, unknown>;
  for (const key of ["status", "statusCode", "code"]) {
    const val = record[key];
    if (typeof val === "number" && Number.isInteger(val) && val >= 100 && val <= 599) {
      return val;
    }
  }

  return null;
}

function extractInternalMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  if (error && typeof error === "object" && "message" in error) {
    const msg = (error as { message?: unknown }).message;
    return typeof msg === "string" ? msg : "";
  }
  return "";
}

function extractErrorName(error: unknown): string {
  if (error instanceof Error) {
    return error.name;
  }
  if (error && typeof error === "object" && "name" in error) {
    const name = (error as { name?: unknown }).name;
    return typeof name === "string" ? name : "";
  }
  return "";
}

/**
 * Maps Gemini SDK, network, and configuration errors to safe HTTP status codes
 * and user-facing messages. Never exposes API keys, stack traces, or raw SDK internals.
 */
export function mapGeminiError(error: unknown): MappedAiError {
  const name = extractErrorName(error);
  const status = extractNumericStatus(error);
  const rawMessage = extractInternalMessage(error);
  const lower = rawMessage.toLowerCase();

  if (lower.includes("gemini_api_key") && lower.includes("missing")) {
    return {
      status: 503,
      code: "missing_api_key",
      message: "The AI assistant is not configured on the server.",
    };
  }

  if (
    name === "AbortError" ||
    name === "TimeoutError" ||
    status === 504 ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    lower.includes("deadline_exceeded") ||
    lower.includes("aborted")
  ) {
    return {
      status: 504,
      code: "timeout",
      message: "The AI assistant took too long to respond. Please try again.",
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied") ||
    lower.includes("unauthenticated")
  ) {
    return {
      status: 503,
      code: "auth_error",
      message: "AI service authentication failed. Please try again later.",
    };
  }

  if (
    status === 429 ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("quota exceeded")
  ) {
    return {
      status: 429,
      code: "rate_limited",
      message:
        "The AI service is temporarily rate-limited. Please wait a moment and try again.",
    };
  }

  if (
    status === 404 ||
    lower.includes("not_found") ||
    lower.includes("is no longer available")
  ) {
    return {
      status: 503,
      code: "model_unavailable",
      message:
        "The configured AI model is currently unavailable. Please try again later.",
    };
  }

  if (status === 400 || lower.includes("invalid_argument")) {
    return {
      status: 400,
      code: "bad_request",
      message:
        "Unable to process that message. Please rephrase or shorten your request.",
    };
  }

  if (
    (status !== null && status >= 500) ||
    lower.includes("unavailable") ||
    lower.includes("internal error") ||
    lower.includes("overloaded") ||
    lower.includes("econnrefused") ||
    lower.includes("fetch failed")
  ) {
    return {
      status: 503,
      code: "upstream_error",
      message:
        "The AI service is temporarily unavailable. Please try again shortly.",
    };
  }

  return {
    status: 500,
    code: "unknown",
    message:
      "Something went wrong while generating a response. Please try again.",
  };
}
