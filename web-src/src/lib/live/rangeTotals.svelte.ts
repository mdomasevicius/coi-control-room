import { flowAt } from '@/lib/analysis'
import { sumComplete, type Range } from '@/lib/range'
import { api } from '@/logic/api/client'
import type { FlowSeries, HistoryResponse, ProductStats } from '@/logic/api/types'
import type { GameClock } from './clock.svelte'
import { LiveResource } from './resource.svelte'

export interface TotalsParams {
  range: Range
  series: FlowSeries[]
  /** Products to cover; omitted: every unlocked product. */
  ids?: string[]
}

const keyOf = (p: TotalsParams | null) =>
  p && !p.range.native && p.ids?.length !== 0 ? JSON.stringify([p.range.last, p.series, p.ids ?? null]) : null

/**
 * Per-product flow totals over a range. A range the game keeps itself is read from `stats`, the caller's flow tuples
 * (no extra request); any other range is summed from monthly history, fetched here when needed.
 *
 * Must be created during component initialisation (it uses $effect).
 */
export class RangeTotals {
  #history: LiveResource<string | null, HistoryResponse | null>

  constructor(
    clock: GameClock,
    private params: () => TotalsParams | null,
    private stats: () => Record<string, ProductStats> | null | undefined,
  ) {
    this.#history = new LiveResource(
      clock,
      () => keyOf(params()),
      async (key, signal) => {
        if (!key) return null
        const [count, series, ids] = JSON.parse(key) as [number, FlowSeries[], string[] | null]
        return api.history({ resolution: 'month', count, series, ...(ids ? { ids } : {}) }, signal)
      },
    )
  }

  get error() {
    return keyOf(this.params()) ? this.#history.error : null
  }

  /** The product's total of `key` over the range; null while it loads or when the game has no such product. */
  get(id: string, key: FlowSeries): number | null {
    const p = this.params()
    if (!p) return null
    if (p.range.native) return flowAt(this.stats()?.[id]?.[key], p.range.native)
    const h = this.#history.data
    if (!h || this.#history.dataParams !== keyOf(p)) return null
    const product = h.products[id]
    if (!product) return null
    return sumComplete(product[key], p.range.last)
  }

  /** Produced minus consumed. */
  net(id: string): number | null {
    const made = this.get(id, 'produced')
    const used = this.get(id, 'consumed')
    return made === null || used === null ? null : made - used
  }
}
