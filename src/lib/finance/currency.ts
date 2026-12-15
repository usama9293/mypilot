export const SUPPORTED_CURRENCIES = [
  "PKR",
  "USD",
  "GBP",
  "EUR",
  "AED",
  "SAR",
  "JPY",
  "KWD",
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const DEFAULT_FINANCE_CURRENCY: SupportedCurrency = "PKR";

export const CURRENCY_MINOR_UNIT_DIGITS: Record<SupportedCurrency, 0 | 2 | 3> =
  {
    PKR: 2,
    USD: 2,
    GBP: 2,
    EUR: 2,
    AED: 2,
    SAR: 2,
    JPY: 0,
    KWD: 3,
  };

export const CURRENCY_LABELS: Record<SupportedCurrency, string> = {
  PKR: "PKR — Pakistani Rupee",
  USD: "USD — US Dollar",
  GBP: "GBP — British Pound",
  EUR: "EUR — Euro",
  AED: "AED — UAE Dirham",
  SAR: "SAR — Saudi Riyal",
  JPY: "JPY — Japanese Yen",
  KWD: "KWD — Kuwaiti Dinar",
};

export const MAX_SAFE_MINOR_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
export const MIN_SAFE_MINOR_BIGINT = -MAX_SAFE_MINOR_BIGINT;

const INTEGER_FORMATTER = new Intl.NumberFormat("en-US", {
  useGrouping: true,
});

export function isSupportedCurrency(value: string): value is SupportedCurrency {
  const normalized = value.trim().toUpperCase();
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(normalized);
}

export function normalizeSupportedCurrency(value: string): SupportedCurrency {
  const normalized = value.trim().toUpperCase();
  if (!isSupportedCurrency(normalized)) {
    throw new Error(`Unsupported currency code: "${value}"`);
  }
  return normalized;
}

export function getCurrencyMinorUnitDigits(currency: string): 0 | 2 | 3 {
  const normalized = normalizeSupportedCurrency(currency);
  return CURRENCY_MINOR_UNIT_DIGITS[normalized];
}

export function toExactBigInt(value: bigint | number | string): bigint {
  if (typeof value === "bigint") {
    return value;
  }

  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new Error(`Unsafe integer value encountered: ${value}`);
    }
    return BigInt(value);
  }

  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Invalid integer string: "${value}"`);
  }
  return BigInt(trimmed);
}

export type ParseAmountResult =
  | { ok: true; bigintValue: bigint; safeNumber: number }
  | { ok: false; error: string };

export function parseMajorAmountToMinor(
  rawInput: string,
  currency: string,
  options?: { allowNegative?: boolean; allowZero?: boolean }
): ParseAmountResult {
  const allowNegative = options?.allowNegative ?? false;
  const allowZero = options?.allowZero ?? false;

  let normalizedCurrency: SupportedCurrency;
  try {
    normalizedCurrency = normalizeSupportedCurrency(currency);
  } catch {
    return { ok: false, error: "Unsupported currency code." };
  }

  const digits = CURRENCY_MINOR_UNIT_DIGITS[normalizedCurrency];
  const cleaned = rawInput.trim().replace(/,/g, "");

  if (cleaned.length === 0) {
    if (allowZero) {
      return { ok: true, bigintValue: BigInt(0), safeNumber: 0 };
    }
    return { ok: false, error: "Amount is required." };
  }

  const match = /^([+-])?(\d+)(?:\.(\d*))?$/.exec(cleaned);
  if (!match) {
    return { ok: false, error: "Please enter a valid numeric amount." };
  }

  const signChar = match[1] ?? "+";
  const wholePart = match[2];
  const fracPart = match[3] ?? "";

  if (signChar === "-" && !allowNegative) {
    return { ok: false, error: "Amount cannot be negative." };
  }

  if (digits === 0 && match[3] !== undefined && fracPart.length > 0) {
    return {
      ok: false,
      error: `${normalizedCurrency} does not use decimal places.`,
    };
  }

  if (fracPart.length > digits) {
    return {
      ok: false,
      error: `${normalizedCurrency} supports at most ${digits} decimal places.`,
    };
  }

  const paddedFrac = digits > 0 ? fracPart.padEnd(digits, "0") : "";
  const factor = BigInt(10) ** BigInt(digits);
  const absMinor =
    BigInt(wholePart) * factor +
    (paddedFrac.length > 0 ? BigInt(paddedFrac) : BigInt(0));

  const signedMinor = signChar === "-" && absMinor > BigInt(0) ? -absMinor : absMinor;

  if (!allowZero && signedMinor === BigInt(0)) {
    return { ok: false, error: "Amount must be greater than zero." };
  }

  if (
    signedMinor > MAX_SAFE_MINOR_BIGINT ||
    signedMinor < MIN_SAFE_MINOR_BIGINT
  ) {
    return {
      ok: false,
      error: "Amount exceeds the maximum supported safe value.",
    };
  }

  return {
    ok: true,
    bigintValue: signedMinor,
    safeNumber: Number(signedMinor),
  };
}

export function formatMinorAmountForInput(
  minor: bigint | number | string,
  currency: string
): string {
  const normalizedCurrency = normalizeSupportedCurrency(currency);
  const digits = CURRENCY_MINOR_UNIT_DIGITS[normalizedCurrency];
  const value = toExactBigInt(minor);
  const isNegative = value < BigInt(0);
  const abs = isNegative ? -value : value;

  if (digits === 0) {
    return `${isNegative ? "-" : ""}${abs.toString()}`;
  }

  const factor = BigInt(10) ** BigInt(digits);
  const whole = abs / factor;
  const remainder = abs % factor;
  const frac = remainder.toString().padStart(digits, "0");

  return `${isNegative ? "-" : ""}${whole.toString()}.${frac}`;
}

export function formatMinorAmount(
  minor: bigint | number | string,
  currency: string
): string {
  const normalizedCurrency = normalizeSupportedCurrency(currency);
  const digits = CURRENCY_MINOR_UNIT_DIGITS[normalizedCurrency];
  const value = toExactBigInt(minor);
  const isNegative = value < BigInt(0);
  const abs = isNegative ? -value : value;

  if (digits === 0) {
    const wholeFormatted = INTEGER_FORMATTER.format(abs);
    return `${isNegative ? "-" : ""}${normalizedCurrency} ${wholeFormatted}`;
  }

  const factor = BigInt(10) ** BigInt(digits);
  const whole = abs / factor;
  const remainder = abs % factor;
  const wholeFormatted = INTEGER_FORMATTER.format(whole);
  const frac = remainder.toString().padStart(digits, "0");

  return `${isNegative ? "-" : ""}${normalizedCurrency} ${wholeFormatted}.${frac}`;
}

export function getCurrencyInputStep(currency: SupportedCurrency): string {
  const digits = CURRENCY_MINOR_UNIT_DIGITS[currency];
  if (digits === 0) return "1";
  return `0.${"0".repeat(digits - 1)}1`;
}

export function getCurrencyInputPlaceholder(
  currency: SupportedCurrency
): string {
  const digits = CURRENCY_MINOR_UNIT_DIGITS[currency];
  if (digits === 0) return "0";
  return `0.${"0".repeat(digits)}`;
}
