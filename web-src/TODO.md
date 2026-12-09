# TODO

## Revisit alerts

The app used to derive its own alerts (products running out, storage full) from stats. That was dropped on
2026-11-08: the game has its own notifications, and invented alerts are misleading next to them (full storage,
for one, is routine in COI and produced an alarm flood).

Before bringing anything like it back:

- Check whether the web API exposes the game's own notifications (`/routes`, `/commands`, new API versions or
  mods). If it does, show those instead of inventing anything.
- If we derive anything ourselves, label it clearly as the app's own estimate, not a game alert. Keep it to
  conditions the player can act on.

## Population, health, Unity

The Settlements page shows everything the web API exposes about settlements: flows tagged consumed/produced by
settlements, and the settlement modules (`Settlement*` entities in `sources`). The API has no population count,
health, Unity or needs-satisfaction data (checked 2026-11-08: no route, and Unity is not a product). If a game update
or mod adds routes for them (`/routes`), add them to the Settlements page.

## Feature ideas (from the default API): done 2026-11-08

All eleven are built:
- **Factory tabs:** Machines, Production chain, Construction & upkeep, Waste & dumping, Mining & fuel.
- **Real-time estimates:** "about N min at 3×" next to "lasts".
- **Products page:** locked products ("N of 215 unlocked").
- **Comparison:** compare products (#/compare).
- **Ctrl+K:** command palette.
- **CSV export:** on charts and tables.
- **Camera:** timelapse.

Not worth it yet: the recycling, research, import and export series are empty in this save; revisit when used.

## Idea: Total / Per month setting (Grafana increase() vs rate())

Noted 2026-12-09. Monthly flows are lumpy: greenhouses harvest in batches and machines run in bursts when their
output has room (potatoes, 12 months in the test save: produced 24, 89, 24, 50, 0, 87, 0, 36, 88, 27, 49, 6). The
player wants a flat "made vs used per month" figure to judge whether supply keeps up.

- **Setting:** a Total | Per month toggle left of the range presets, saved like the range. Total is today's behaviour
  (`increase()` over the range); Per month divides every flow by the range's months (`rate()`, per game month).
- **Charts:** in Per month mode a trailing average with the preset as the window (1M raw, 3M = 3-month average,
  12M = 12-month average). Fetch N−1 extra months so the first point is a full average.
- **Convert only flows.** Leave stock, storage, runway, ratios, electricity/computing (already rates) and population
  alone.
- **Where:** the conversion fits in one place for most pages (`RangeTotals`, `modAt`), plus the chart windows
  (`historyWindow`, `modWindow`), labels ("Produced /mo (3M avg)"), CSV headers, and the per-building breakdowns
  (divide by the period actually shown). About 15–20 files, front end only.
- **Rough edges:** MTD early in a month extrapolates from a few days and is noisy.
- **Bonus:** in Per month mode the product page's "All flows" columns (1M, 3M, 12M…) read as a trend.

"Per month" lines up with the game's own figures: a recipe's "/ 60" is per 60 s at 1×, which is one game month
(20 ticks per day, 30 days per month).

## Idea: capacity vs actual

Flow stats can't show spare capacity: production only equals what was used. Both options need new C# routes;
check first what the game's assemblies expose.

1. **Machine status per recipe:** working / output full / missing input / no power. "Output full" means spare
   capacity and "missing input" means a shortage. This is the most direct answer to "do I need more?".
2. **Maximum possible output:** machines × recipe output per 60 s, shown as "max 120/mo, using 44/mo". Farms are
   harder (crop, fertility, rain).
