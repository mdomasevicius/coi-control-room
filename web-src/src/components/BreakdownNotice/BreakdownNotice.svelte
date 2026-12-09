<script lang="ts">
  import Info from '@lucide/svelte/icons/info'
  import { PERIOD_NAMES, type Range } from '@/lib/range'

  // For views built only on the game's per-building breakdown (sources), which it keeps for its own periods only:
  // says which period is shown instead when the selected range isn't one of them. Renders nothing otherwise.
  let { range }: { range: Range } = $props()
</script>

{#if !range.breakdownExact}
  <p class="flex items-center gap-1.5 text-sm text-ink-2">
    <Info size={15} class="shrink-0" aria-hidden="true" />
    Showing {PERIOD_NAMES[range.breakdown]}: the game keeps no per-building figures for {range.label}.
  </p>
{/if}
