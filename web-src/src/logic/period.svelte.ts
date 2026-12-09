import { DEFAULT_PRESET, LEGACY_PRESET, PRESETS, resolveRange, type Preset, type Range } from '@/lib/range'
import { load, save } from '@/lib/storage'

const KEY = 'control-room:period'

const find = (id: string) => PRESETS.find((p) => p.id === (LEGACY_PRESET[id] ?? id))

/**
 * The date range every page shows (see lib/range for the presets): one app-wide choice in the top bar, persisted,
 * instead of a switch per page. Pages read `globalRange.at(date)` for the concrete months on the current game date.
 */
class GlobalRange {
  preset = $state.raw<Preset>(find(load<string>(KEY, DEFAULT_PRESET)) ?? find(DEFAULT_PRESET)!)

  set(id: string) {
    const p = find(id)
    if (!p) return
    this.preset = p
    save(KEY, p.id)
  }

  /** The range on the game date `date` ("Y-M-D"). */
  at(date: string | undefined): Range {
    return resolveRange(this.preset, date)
  }
}

export const globalRange = new GlobalRange()
