// The app-wide date range ("MTD", "3M", "All"): presets are plain data, and everything a page needs from one (totals,
// chart window, monthly rates, the breakdown period) is derived from its span here. Adding a preset is adding a line
// to PRESETS.
//
// Where a range matches a period the game keeps itself (this month, last month, this year, lifetime), its totals are
// the game's own figures. The rest (3M, 6M, 12M, …) are summed from monthly history over the last complete months, so
// they never reset to zero when a new month or year starts.
import { DAYS_PER_MONTH, MONTHS_PER_YEAR, parseGameDate, type GameDate } from '@/logic/api/gameDate'
import type { FlowPeriod } from '@/logic/api/types'

/** What a preset covers: the last N complete months, this month or year so far, or the whole game. */
export type Span = { last: number } | { toDate: 'month' | 'year' } | { all: true }

export interface Preset {
  id: string
  /** Short label for the picker ("3M"). */
  label: string
  /** Full name, for tooltips and panel notes ("Last 3 months"). */
  title: string
  span: Span
}

export const PRESETS: readonly Preset[] = [
  { id: 'mtd', label: 'MTD', title: 'This month so far', span: { toDate: 'month' } },
  { id: '1m', label: '1M', title: 'Last month', span: { last: 1 } },
  { id: '3m', label: '3M', title: 'Last 3 months', span: { last: 3 } },
  { id: '6m', label: '6M', title: 'Last 6 months', span: { last: 6 } },
  { id: '12m', label: '12M', title: 'Last 12 months', span: { last: 12 } },
  { id: 'ytd', label: 'YTD', title: 'This year so far', span: { toDate: 'year' } },
  { id: 'all', label: 'All', title: 'Since the game began', span: { all: true } },
]

export const DEFAULT_PRESET = '1m'

export interface Range {
  preset: Preset
  /** The game's own period that is exactly this range, or null: then totals are sums of monthly history. */
  native: FlowPeriod | null
  /** Complete months to sum, newest first, when `native` is null. */
  last: number
  /** Length in months, counting the elapsed part of a month in progress (for per-month rates). */
  months: number
  /**
   * For data the game only has for its own periods (the sources breakdown): the period closest to this range, and
   * whether it is this range exactly.
   */
  breakdown: FlowPeriod
  breakdownExact: boolean
  /** Lower-case title for notes next to panel titles ("last 3 months"). */
  label: string
}

const NATIVE_MONTHS: Partial<Record<FlowPeriod, (d: GameDate) => number>> = {
  lastMonth: () => 1,
  lastYear: () => MONTHS_PER_YEAR,
  lifetime: (d) => lifetimeMonths(d),
}

const lifetimeMonths = (d: GameDate) => (d.year - 1) * MONTHS_PER_YEAR + d.month - 1 + d.day / DAYS_PER_MONTH

/** The preset as concrete months on the game date `date` ("Y-M-D"; before the first poll, day one of the game). */
export function resolveRange(preset: Preset, date: string | undefined): Range {
  const d = date ? parseGameDate(date) : { year: 1, month: 1, day: 1 }
  const inMonth = d.day / DAYS_PER_MONTH
  const span = preset.span
  let native: FlowPeriod | null = null
  let last = 0
  let months: number
  if ('all' in span) {
    native = 'lifetime'
    months = lifetimeMonths(d)
  } else if ('toDate' in span) {
    native = span.toDate === 'month' ? 'thisMonth' : 'thisYear'
    months = span.toDate === 'month' ? inMonth : d.month - 1 + inMonth
  } else {
    last = span.last
    months = span.last
    if (span.last === 1) native = 'lastMonth'
    // In the first month of a year the last 12 complete months are exactly last year.
    else if (span.last === MONTHS_PER_YEAR && d.month === 1) native = 'lastYear'
  }
  // Closest by ratio of lengths, so 3 months reads as last month and 6 as last year.
  const breakdown =
    native ??
    (Object.entries(NATIVE_MONTHS) as [FlowPeriod, (d: GameDate) => number][]).reduce(
      (best, [p, len]) => {
        const off = Math.abs(Math.log(Math.max(len(d), 1) / months))
        return off < best.off ? { p, off } : best
      },
      { p: 'lastMonth' as FlowPeriod, off: Infinity },
    ).p
  return { preset, native, last, months, breakdown, breakdownExact: native !== null, label: preset.title.toLowerCase() }
}

/** Old saved values (the game's period names) to presets. */
export const LEGACY_PRESET: Record<string, string> = {
  thisMonth: 'mtd',
  lastMonth: '1m',
  thisYear: 'ytd',
  lastYear: '12m',
  lifetime: 'all',
}

/** Display name of a game period, for breakdown notes. */
export const PERIOD_NAMES: Record<FlowPeriod, string> = {
  thisMonth: 'this month',
  lastMonth: 'last month',
  thisYear: 'this year',
  lastYear: 'last year',
  lifetime: 'lifetime',
}

/** Note for a breakdown panel: the range, or the period actually shown when the game has no breakdown for it. */
export const breakdownNote = (r: Range) => (r.breakdownExact ? r.label : `${PERIOD_NAMES[r.breakdown]} (no ${r.preset.label} breakdown)`)

/**
 * The span a chart shows for a range: the range itself, but at least 12 months for context; by month up to three
 * years, by year beyond that, and every year for the whole game.
 */
export function chartSpan(r: Range, date: string | undefined): { resolution: 'month' | 'year'; count: number; title: string } {
  const d = date ? parseGameDate(date) : { year: 1, month: 1, day: 1 }
  if ('all' in r.preset.span && d.year > 1) return { resolution: 'year', count: d.year - 1, title: 'All years' }
  const months = Math.max(MONTHS_PER_YEAR, Math.ceil(r.months))
  if (months > 3 * MONTHS_PER_YEAR) {
    const years = Math.ceil(months / MONTHS_PER_YEAR)
    return { resolution: 'year', count: years, title: `Last ${years} years` }
  }
  return { resolution: 'month', count: months, title: `Last ${months} months` }
}

/**
 * The total over the last `n` complete months of a /api/v1 history series (oldest first, then the month in
 * progress, which is left out).
 */
export const sumComplete = (values: number[] | null | undefined, n: number) =>
  (values ?? []).slice(0, -1).slice(-n).reduce((a, v) => a + v, 0)

/** The total of a range from newest-first complete months (`values[0]` = last month); null without the data. */
export const sumLast = (values: number[] | null | undefined, n: number) =>
  values ? values.slice(0, n).reduce((a, v) => a + v, 0) : null

/** The mean of a range from newest-first complete months, for rates and levels. */
export const meanLast = (values: number[] | null | undefined, n: number) => {
  const v = values?.slice(0, n)
  return v?.length ? v.reduce((a, x) => a + x, 0) / v.length : null
}
