// Shared bits for pages fed by the ControlRoom mod's routes (Power, Settlements health): its period set, the chart
// window each period shows, and the "mod missing" error. Mod history series start with the newest *completed*
// period, unlike /api/v1 history (oldest first, then the one in progress).
import { ApiError } from '@/logic/api/client'
import { addPeriods, parseGameDate } from '@/logic/api/gameDate'
import type { ModPeriods, UnityPeriod, UnityResolution } from '@/logic/api/types'
import { chartSpan, meanLast, sumLast, type Range } from '@/lib/range'

/**
 * The game's mod-side stats have no "this month"; pages build it from this month's finished days (`thisMonthDays`).
 * Finished days of the current month for a game date "Y-M-D" (day 1: none yet).
 */
export const thisMonthDays = (date: string | undefined) => (date ? Math.max(0, parseGameDate(date).day - 1) : 0)

/** Mean of a newest-first daily series' first `n` days. */
export const meanOf = (values: number[] | null | undefined, n: number) => {
  const v = (values ?? []).slice(0, n)
  return v.length ? v.reduce((a, x) => a + x, 0) / v.length : 0
}

/** A period value from a mod stats object; this month comes from daily values instead. */
export type { UnityPeriod }

export interface ModWindow {
  resolution: UnityResolution
  /** Newest completed periods to skip (last year skips this year's finished months). */
  skip: number
  take: number
  /** Panel title for the window. */
  title: string
  /** Labels oldest first, one per kept period. */
  labels: string[]
}

/** The chart window a range shows (see lib/range chartSpan), in the mod's newest-first series. */
export function modWindow(range: Range, date: string | undefined): ModWindow | null {
  if (!date) return null
  const today = parseGameDate(date)
  const monthStart = { year: today.year, month: today.month, day: 1 }
  const { resolution, count, title } = chartSpan(range, date)
  const label =
    resolution === 'year'
      ? (back: number) => `Y${today.year - 1 - back}`
      : (back: number) => {
          const d = addPeriods(monthStart, 'month', -(back + 1))
          return `Y${d.year} M${d.month}`
        }
  const take = Math.min(1000, count)
  return {
    resolution: resolution === 'year' ? 'years' : 'months',
    skip: 0,
    take,
    title,
    labels: Array.from({ length: take }, (_, k) => label(take - 1 - k)),
  }
}

/** Complete months of mod history a range needs (at least `min`, e.g. 12 for trend columns). */
export const monthsNeeded = (range: Range, min = 0) => Math.min(1000, Math.max(min, range.native ? 0 : range.last))

/**
 * A mod figure over a range. The mod reports its own periods (`periods`; no "this month"), so this month comes from
 * this month's finished days (`days`, newest first) and the other ranges from complete months (`months`, newest
 * first): summed for amounts (Unity), averaged for rates and levels (kW, health).
 */
export function modAt(
  range: Range,
  src: { periods?: Partial<ModPeriods> | null; months?: number[] | null; days?: number[] | null; daysElapsed?: number },
  agg: 'sum' | 'mean',
): number | null {
  if (range.native === 'thisMonth') {
    const n = src.daysElapsed ?? 0
    return agg === 'sum' ? (sumLast(src.days, n) ?? 0) : meanOf(src.days, n)
  }
  if (range.native) return src.periods?.[range.native as UnityPeriod] ?? null
  return agg === 'sum' ? sumLast(src.months, range.last) : meanLast(src.months, range.last)
}

/** How many periods to request for a window. */
export const windowCount = (w: ModWindow) => Math.min(1000, w.skip + w.take)

/** A newest-first mod series cut to the window, oldest first (padded with zeros where the game has no data). */
export function windowed(values: number[] | null | undefined, w: ModWindow): number[] {
  const kept = (values ?? []).slice(w.skip, w.skip + w.take).reverse()
  return [...Array(Math.max(0, w.take - kept.length)).fill(0), ...kept]
}

/** The last 12 completed months of a newest-first series, oldest first, for sparklines. */
export const lastMonths = (values: number[] | null | undefined) => [...(values ?? []).slice(0, 12)].reverse()

export function modMissing(what: string) {
  return `${what} comes from the Control Room mod, which this game hasn't loaded (or loaded in an older version). Install it (make deploy) and restart the game.`
}

/** Runs a mod request, turning its 404 (mod not loaded) into a readable error. */
export async function fromMod<T>(what: string, load: () => Promise<T>): Promise<T> {
  try {
    return await load()
  } catch (e) {
    throw e instanceof ApiError && e.status === 404 ? new Error(modMissing(what)) : e
  }
}

/** Mod request for an optional card: null when the mod (or route) isn't there. */
export async function optionalMod<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load()
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

// ---- units ----
const one = new Intl.NumberFormat('en', { maximumFractionDigits: 1 })

/** Electricity in kW (the game's unit) as kW / MW / GW. */
export function formatPower(kw: number | null | undefined): string {
  if (kw === null || kw === undefined) return '–'
  if (kw === 0) return '0'
  const a = Math.abs(kw)
  if (a >= 1_000_000) return `${one.format(kw / 1_000_000)} GW`
  if (a >= 1000) return `${one.format(kw / 1000)} MW`
  return `${Math.round(kw)} kW`
}

const two = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })

/** Computing: the game's raw value is TFLOPS; like its own UI, 8232 reads "8.23 PF". */
export function formatComputing(tf: number | null | undefined): string {
  if (tf === null || tf === undefined) return '–'
  if (tf === 0) return '0'
  const a = Math.abs(tf)
  if (a >= 1_000_000) return `${two.format(tf / 1_000_000)} EF`
  if (a >= 1000) return `${two.format(tf / 1000)} PF`
  return `${one.format(tf)} TF`
}

/**
 * A grid's surplus right now: capacity minus what is used (the larger of consumption and demand). In computing the
 * data centers always "produce" their full capacity, so use is the demand (the game's "Consumption" line).
 */
export function gridSurplus(used: number, capacity: number) {
  const surplus = capacity - used
  return { surplus, share: capacity > 0 ? surplus / capacity : null, low: capacity > 0 && surplus / capacity < 0.1 }
}
