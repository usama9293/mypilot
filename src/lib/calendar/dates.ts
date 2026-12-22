import {
  DEFAULT_DASHBOARD_TIMEZONE,
  DEFAULT_DASHBOARD_WEEK_STARTS_ON,
  getDashboardDateContext,
  resolveSafeDashboardTimezone,
  resolveSafeWeekStartsOn,
} from "@/lib/dashboard/date-context";

export {
  DEFAULT_DASHBOARD_TIMEZONE,
  DEFAULT_DASHBOARD_WEEK_STARTS_ON,
  getDashboardDateContext,
  resolveSafeDashboardTimezone,
  resolveSafeWeekStartsOn,
};

export const CALENDAR_VIEWS = ["month", "week"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export type CalendarWeekRange = {
  anchorDateIso: string;
  weekStartsOn: number;
  startIso: string;
  endIso: string;
  dates: string[];
};

export type CalendarMonthGridRange = {
  anchorDateIso: string;
  monthIso: string;
  monthStartIso: string;
  monthEndIso: string;
  weekStartsOn: number;
  gridStartIso: string;
  gridEndIso: string;
  dates: string[];
  weeks: string[][];
};

export type VisibleCalendarRange = {
  view: CalendarView;
  anchorDateIso: string;
  monthIso: string;
  weekStartsOn: number;
  startIso: string;
  endIso: string;
  dates: string[];
};

function parseIsoDateToUtc(isoDate: string): Date | null {
  if (typeof isoDate !== "string") {
    return null;
  }

  const match = ISO_DATE_REGEX.exec(isoDate);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return utcDate;
}

function assertValidIsoDate(isoDate: string): Date {
  const parsed = parseIsoDateToUtc(isoDate);
  if (!parsed) {
    throw new RangeError(`Invalid ISO calendar date: "${String(isoDate)}"`);
  }
  return parsed;
}

function formatUtcIsoDate(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  return parseIsoDateToUtc(value) !== null;
}

export function parseCalendarView(
  value: string | string[] | null | undefined
): CalendarView {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "week" ? "week" : "month";
}

export function resolveAnchorDateIso(
  candidate: string | string[] | null | undefined,
  fallbackTodayIso: string
): string {
  const raw = Array.isArray(candidate) ? candidate[0] : candidate;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (isValidIsoDate(trimmed)) {
      return trimmed;
    }
  }

  if (isValidIsoDate(fallbackTodayIso)) {
    return fallbackTodayIso;
  }

  return getDashboardDateContext().todayIso;
}

/**
 * Returns the weekday integer using the existing Sunday = 0 .. Saturday = 6 convention.
 */
export function getWeekday(isoDate: string): number {
  const utcDate = assertValidIsoDate(isoDate);
  return utcDate.getUTCDay();
}

export function addDaysIso(isoDate: string, days: number): string {
  const utcDate = assertValidIsoDate(isoDate);
  if (typeof days !== "number" || !Number.isInteger(days)) {
    throw new RangeError(`Days offset must be an integer, received: ${days}`);
  }

  const shifted = new Date(
    Date.UTC(
      utcDate.getUTCFullYear(),
      utcDate.getUTCMonth(),
      utcDate.getUTCDate() + days
    )
  );
  return formatUtcIsoDate(shifted);
}

/**
 * Adds a whole number of calendar months, clamping the day to the target month's last day
 * (e.g. 2026-01-31 + 1 month -> 2026-02-28).
 */
export function addMonthsIso(isoDate: string, months: number): string {
  const utcDate = assertValidIsoDate(isoDate);
  if (typeof months !== "number" || !Number.isInteger(months)) {
    throw new RangeError(
      `Months offset must be an integer, received: ${months}`
    );
  }

  const startYear = utcDate.getUTCFullYear();
  const startMonthIndex = utcDate.getUTCMonth();
  const startDay = utcDate.getUTCDate();

  const totalMonths = startYear * 12 + startMonthIndex + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIndex = ((totalMonths % 12) + 12) % 12;

  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonthIndex + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(startDay, lastDayOfTargetMonth);

  return formatUtcIsoDate(
    new Date(Date.UTC(targetYear, targetMonthIndex, clampedDay))
  );
}

export function enumerateIsoDates(startIso: string, endIso: string): string[] {
  assertValidIsoDate(startIso);
  assertValidIsoDate(endIso);

  if (endIso < startIso) {
    return [];
  }

  const dates: string[] = [];
  let cursor = startIso;
  while (cursor <= endIso) {
    dates.push(cursor);
    cursor = addDaysIso(cursor, 1);
  }
  return dates;
}

export function getOrderedWeekdays(weekStartsOn?: number | null): number[] {
  const start = resolveSafeWeekStartsOn(weekStartsOn);
  return Array.from({ length: 7 }, (_, index) => (start + index) % 7);
}

export function getWeekRange(
  anchorDateIso: string,
  weekStartsOn?: number | null
): CalendarWeekRange {
  assertValidIsoDate(anchorDateIso);
  const safeWeekStartsOn = resolveSafeWeekStartsOn(weekStartsOn);
  const weekday = getWeekday(anchorDateIso);
  const daysSinceWeekStart = (weekday - safeWeekStartsOn + 7) % 7;

  const startIso = addDaysIso(anchorDateIso, -daysSinceWeekStart);
  const endIso = addDaysIso(startIso, 6);
  const dates = enumerateIsoDates(startIso, endIso);

  return {
    anchorDateIso,
    weekStartsOn: safeWeekStartsOn,
    startIso,
    endIso,
    dates,
  };
}

export function getMonthGridRange(
  anchorDateIso: string,
  weekStartsOn?: number | null
): CalendarMonthGridRange {
  const anchorUtc = assertValidIsoDate(anchorDateIso);
  const safeWeekStartsOn = resolveSafeWeekStartsOn(weekStartsOn);

  const year = anchorUtc.getUTCFullYear();
  const monthIndex = anchorUtc.getUTCMonth();

  const monthStartUtc = new Date(Date.UTC(year, monthIndex, 1));
  const monthEndUtc = new Date(Date.UTC(year, monthIndex + 1, 0));

  const monthStartIso = formatUtcIsoDate(monthStartUtc);
  const monthEndIso = formatUtcIsoDate(monthEndUtc);
  const monthIso = monthStartIso.slice(0, 7);

  const firstWeekday = monthStartUtc.getUTCDay();
  const leadingDays = (firstWeekday - safeWeekStartsOn + 7) % 7;
  const gridStartIso = addDaysIso(monthStartIso, -leadingDays);

  const lastWeekday = monthEndUtc.getUTCDay();
  const weekEndWeekday = (safeWeekStartsOn + 6) % 7;
  const trailingDays = (weekEndWeekday - lastWeekday + 7) % 7;
  const gridEndIso = addDaysIso(monthEndIso, trailingDays);

  const dates = enumerateIsoDates(gridStartIso, gridEndIso);
  const weeks: string[][] = [];
  for (let i = 0; i < dates.length; i += 7) {
    weeks.push(dates.slice(i, i + 7));
  }

  return {
    anchorDateIso,
    monthIso,
    monthStartIso,
    monthEndIso,
    weekStartsOn: safeWeekStartsOn,
    gridStartIso,
    gridEndIso,
    dates,
    weeks,
  };
}

export function getVisibleCalendarRange(options: {
  view: CalendarView;
  anchorDateIso: string;
  weekStartsOn?: number | null;
}): VisibleCalendarRange {
  const { view, anchorDateIso, weekStartsOn } = options;

  if (view === "week") {
    const week = getWeekRange(anchorDateIso, weekStartsOn);
    return {
      view: "week",
      anchorDateIso: week.anchorDateIso,
      monthIso: week.anchorDateIso.slice(0, 7),
      weekStartsOn: week.weekStartsOn,
      startIso: week.startIso,
      endIso: week.endIso,
      dates: week.dates,
    };
  }

  const month = getMonthGridRange(anchorDateIso, weekStartsOn);
  return {
    view: "month",
    anchorDateIso: month.anchorDateIso,
    monthIso: month.monthIso,
    weekStartsOn: month.weekStartsOn,
    startIso: month.gridStartIso,
    endIso: month.gridEndIso,
    dates: month.dates,
  };
}

export function formatMonthYearLabel(isoDate: string): string {
  const utcDate = assertValidIsoDate(isoDate);
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(utcDate);
}

export function formatWeekRangeLabel(startIso: string, endIso: string): string {
  const startUtc = assertValidIsoDate(startIso);
  const endUtc = assertValidIsoDate(endIso);

  const sameYear = startUtc.getUTCFullYear() === endUtc.getUTCFullYear();
  const sameMonth = sameYear && startUtc.getUTCMonth() === endUtc.getUTCMonth();

  if (sameMonth) {
    const monthName = new Intl.DateTimeFormat("en-US", {
      month: "short",
      timeZone: "UTC",
    }).format(startUtc);
    return `${monthName} ${startUtc.getUTCDate()}–${endUtc.getUTCDate()}, ${endUtc.getUTCFullYear()}`;
  }

  const startFormatted = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(startUtc);

  const endFormatted = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(endUtc);

  return `${startFormatted} – ${endFormatted}`;
}

export function formatDayLabel(isoDate: string): string {
  const utcDate = assertValidIsoDate(isoDate);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(utcDate);
}
