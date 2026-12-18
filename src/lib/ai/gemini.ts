import "server-only";
import { GoogleGenAI } from "@google/genai";

let cachedClient: GoogleGenAI | null = null;

function assertServerEnvironment(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "The Gemini client is server-only and cannot be used in browser code."
    );
  }
}

function getRequiredGeminiApiKey(): string {
  assertServerEnvironment();

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Missing GEMINI_API_KEY environment variable. Set GEMINI_API_KEY on the server before using the Gemini client."
    );
  }

  return apiKey;
}

/**
 * Returns a reusable, server-only GoogleGenAI client initialized from
 * process.env.GEMINI_API_KEY. Lazily instantiated so build-time module
 * evaluation does not fail when environment variables are absent.
 */
export function getGeminiClient(): GoogleGenAI {
  assertServerEnvironment();

  if (cachedClient) {
    return cachedClient;
  }

  const apiKey = getRequiredGeminiApiKey();
  cachedClient = new GoogleGenAI({ apiKey });
  return cachedClient;
}
