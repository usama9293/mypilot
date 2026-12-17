import { getMonthDateRange } from "@/lib/finance/reporting";

export const DEFAULT_DASHBOARD_TIMEZONE = "Asia/Karachi";
export const DEFAULT_DASHBOARD_WEEK_STARTS_ON = 1; // Monday (0 = Sunday .. 6 = Saturday)

export type DailySalutation =
  | "Good morning"
  | "Good afternoon"
  | "Good evening";

export type DailyGreeting = {
  salutation: DailySalutation;
  fullGreeting: string;
};

export type DashboardDateContext = {
  timezone: string;
  weekStartsOn: number;
  todayIso: string;
  todayWeekday: number;
  localHour: number;
  weekStartIso: string;
  weekEndIso: string;
  currentMonthIso: string;
  monthStartIso: string;
  monthEndIso: string;
  monthLastDayIso: string;
  formattedTodayLabel: string;
};

export function resolveSafeDashboardTimezone(
  timezone?: string | null
): string {
  const candidate = timezone?.trim();
  if (!candidate) {
    return DEFAULT_DASHBOARD_TIMEZONE;
  }

  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: candidate }).format(
      new Date()
    );
    return candidate;
  } catch {
    return DEFAULT_DASHBOARD_TIMEZONE;
  }
}

export function resolveSafeWeekStartsOn(weekStartsOn?: number | null): number {
  if (
    typeof weekStartsOn === "number" &&
    Number.isInteger(weekStartsOn) &&
    weekStartsOn >= 0 &&
    weekStartsOn <= 6
  ) {
    return weekStartsOn;
  }

  return DEFAULT_DASHBOARD_WEEK_STARTS_ON;
}

function formatUtcIsoDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${String(year).padStart(4, "0")}-${month}-${day}`;
}

export function getDashboardDateContext(options?: {
  timezone?: string | null;
  weekStartsOn?: number | null;
  now?: Date;
}): DashboardDateContext {
  const now = options?.now ?? new Date();
  const timezone = resolveSafeDashboardTimezone(options?.timezone);
  const weekStartsOn = resolveSafeWeekStartsOn(options?.weekStartsOn);

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const yearStr = parts.find((p) => p.type === "year")?.value ?? "2026";
  const monthStr = parts.find((p) => p.type === "month")?.value ?? "01";
  const dayStr = parts.find((p) => p.type === "day")?.value ?? "01";
  const hourStr = parts.find((p) => p.type === "hour")?.value ?? "00";

  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const parsedHour = Number(hourStr);
  const localHour =
    Number.isInteger(parsedHour) && parsedHour >= 0 && parsedHour <= 23
      ? parsedHour
      : 0;

  const todayIso = `${yearStr}-${monthStr}-${dayStr}`;
  const currentMonthIso = `${yearStr}-${monthStr}`;

  const todayUtc = new Date(Date.UTC(year, month - 1, day));
  const todayWeekday = todayUtc.getUTCDay();

  const daysSinceWeekStart = (todayWeekday - weekStartsOn + 7) % 7;
  const weekStartUtc = new Date(todayUtc);
  weekStartUtc.setUTCDate(todayUtc.getUTCDate() - daysSinceWeekStart);

  const weekEndUtc = new Date(weekStartUtc);
  weekEndUtc.setUTCDate(weekStartUtc.getUTCDate() + 6);

  const { monthStartIso, monthEndIso } = getMonthDateRange(currentMonthIso);

  const monthEndParts = monthEndIso.split("-").map(Number);
  const monthLastDayUtc = new Date(
    Date.UTC(monthEndParts[0], monthEndParts[1] - 1, monthEndParts[2] - 1)
  );
  const monthLastDayIso = formatUtcIsoDate(monthLastDayUtc);

  const formattedTodayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(todayUtc);

  return {
    timezone,
    weekStartsOn,
    todayIso,
    todayWeekday,
    localHour,
    weekStartIso: formatUtcIsoDate(weekStartUtc),
    weekEndIso: formatUtcIsoDate(weekEndUtc),
    currentMonthIso,
    monthStartIso,
    monthEndIso,
    monthLastDayIso,
    formattedTodayLabel,
  };
}

export function formatTimestampToLocalDateIso(
  timestampIso: string | null | undefined,
  timezone: string
): string | null {
  if (!timestampIso) {
    return null;
  }

  const parsed = new Date(timestampIso);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const safeTz = resolveSafeDashboardTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  if (!year || !month || !day) {
    return null;
  }

  return `${year}-${month}-${day}`;
}

export function getDailyGreeting(
  localHour: number,
  displayName?: string | null
): DailyGreeting {
  const normalizedHour =
    Number.isFinite(localHour) ? Math.trunc(localHour) : 12;

  let salutation: DailySalutation;
  if (normalizedHour >= 5 && normalizedHour < 12) {
    salutation = "Good morning";
  } else if (normalizedHour >= 12 && normalizedHour < 17) {
    salutation = "Good afternoon";
  } else {
    salutation = "Good evening";
  }

  const cleanName = displayName?.trim();
  const fullGreeting = cleanName ? `${salutation}, ${cleanName}` : salutation;

  return { salutation, fullGreeting };
}
