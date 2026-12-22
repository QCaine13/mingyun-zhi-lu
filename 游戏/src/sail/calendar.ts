// Game calendar: an integer minute clock on a 365-day year (the world layer's climate year has no leap
// days), conversion to the world layer's WorldDate, and daylight for a date and latitude.
// Local solar time: the clock is read as the ship's local solar time (no time zones in 1550).
import type { WorldDate } from '../world/index.ts';
import { SAIL_CONFIG } from './config.ts';

export const MINUTES_PER_DAY = 1440;
export const DAYS_PER_YEAR = 365;
export const MINUTES_PER_YEAR = MINUTES_PER_DAY * DAYS_PER_YEAR;
export const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const MONTH_STARTS = MONTH_DAYS.map((_, m) => MONTH_DAYS.slice(0, m).reduce<number>((a, b) => a + b, 0));

/** The game clock. `minute` counts from 1 January 00:00 of `year`, 0 ≤ minute < 525600. Integers only. */
export interface Clock {
  year: number;
  minute: number;
}

/** A readable date. `day` is the day of the month (1-based); `hour` and `minuteOfHour` are local solar time. */
export interface CalendarDate {
  year: number;
  month: number;
  day: number;
  hour: number;
  minuteOfHour: number;
  /** Day of the year, 0-based, with the fraction of the day (the save format's `calendar.day`). */
  dayOfYear: number;
}

export function clockFrom(date: { year: number; month: number; day: number; hour?: number; minute?: number }): Clock {
  const { year, month, day } = date;
  const hour = date.hour ?? 0;
  const minute = date.minute ?? 0;
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12
      || !Number.isInteger(day) || day < 1 || day > MONTH_DAYS[month - 1]
      || !Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    throw new RangeError(`Invalid calendar date: ${year}-${month}-${day} ${hour}:${minute}`);
  }
  return { year, minute: (MONTH_STARTS[month - 1] + day - 1) * MINUTES_PER_DAY + hour * 60 + minute };
}

/** Advance by whole minutes, rolling the year over. */
export function addMinutes(clock: Clock, minutes: number): Clock {
  const total = clock.minute + minutes;
  const years = Math.floor(total / MINUTES_PER_YEAR);
  return { year: clock.year + years, minute: total - years * MINUTES_PER_YEAR };
}

/** Whole days since 1 January of year 0: the key that tells two days apart across years. */
export function absoluteDay(clock: Clock): number {
  return clock.year * DAYS_PER_YEAR + Math.floor(clock.minute / MINUTES_PER_DAY);
}

export function calendarDate(clock: Clock): CalendarDate {
  const dayIndex = Math.floor(clock.minute / MINUTES_PER_DAY);
  let month = 0;
  while (month < 11 && dayIndex >= MONTH_STARTS[month + 1]) month++;
  const inDay = clock.minute - dayIndex * MINUTES_PER_DAY;
  return {
    year: clock.year, month: month + 1, day: dayIndex - MONTH_STARTS[month] + 1,
    hour: Math.floor(inDay / 60), minuteOfHour: inDay % 60, dayOfYear: clock.minute / MINUTES_PER_DAY,
  };
}

/** The world layer's date (month, fractional day of the month ≥ 1). */
export function worldDate(clock: Clock): WorldDate {
  const d = calendarDate(clock);
  return { month: d.month, day: d.day + (d.hour * 60 + d.minuteOfHour) / MINUTES_PER_DAY };
}

export const DAY_PHASES = [
  { id: 'night', label: '夜晚' },
  { id: 'dawn', label: '清晨' },
  { id: 'day', label: '白天' },
  { id: 'dusk', label: '黄昏' },
] as const;
export type DayPhase = (typeof DAY_PHASES)[number]['id'];

export interface Daylight {
  /** Local solar hours; null in polar day or polar night. */
  sunrise: number | null;
  sunset: number | null;
  /** Hours of sun above the horizon (0..24). */
  dayLengthHours: number;
  /** Sun elevation now, degrees. */
  sunElevationDeg: number;
  /** 0 (night) .. 1 (full day): linear in sun elevation across ±twilightDeg. Drives light interpolation. */
  light: number;
  phase: DayPhase;
}

const RAD = Math.PI / 180;

/** Solar declination (degrees) for a 0-based day of the year: a cosine fit good to about a degree. */
export function declinationDeg(dayOfYear: number): number {
  return -23.44 * Math.cos((2 * Math.PI / DAYS_PER_YEAR) * (dayOfYear + 10));
}

export function daylightAt(lat: number, clock: Clock, twilightDeg: number = SAIL_CONFIG.twilightDeg): Daylight {
  const dayOfYear = clock.minute / MINUTES_PER_DAY;
  const hour = (clock.minute % MINUTES_PER_DAY) / 60;
  const decl = declinationDeg(Math.floor(dayOfYear) + 0.5) * RAD;
  const phi = Math.max(-89.9, Math.min(89.9, lat)) * RAD;
  const cosH0 = -Math.tan(phi) * Math.tan(decl);
  let sunrise: number | null = null;
  let sunset: number | null = null;
  let dayLengthHours: number;
  if (cosH0 <= -1) dayLengthHours = 24;
  else if (cosH0 >= 1) dayLengthHours = 0;
  else {
    const h0 = Math.acos(cosH0) / RAD;
    dayLengthHours = (2 * h0) / 15;
    sunrise = 12 - h0 / 15;
    sunset = 12 + h0 / 15;
  }
  const sinEl = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos((hour - 12) * 15 * RAD);
  const sunElevationDeg = Math.asin(Math.max(-1, Math.min(1, sinEl))) / RAD;
  const light = Math.max(0, Math.min(1, (sunElevationDeg + twilightDeg) / (2 * twilightDeg)));
  const phase: DayPhase = sunElevationDeg < -twilightDeg ? 'night'
    : sunElevationDeg > twilightDeg ? 'day' : hour < 12 ? 'dawn' : 'dusk';
  return { sunrise, sunset, dayLengthHours, sunElevationDeg, light, phase };
}
