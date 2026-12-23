# Pattern detection

**Current settings (1.0.0).** 3–25 steps, a 30-minute window, and a pause of 8 seconds that ends a task (5–30 in Settings).
Three repeats by default (2–5 in Settings). Dropdown values are ignored when counting, and a value that varies becomes a
question. A task may cross two enabled sites. The time each repeat took gives the “by hand” time used for time saved.

A repeat is one completed, independent occurrence of the same normalized sequence on the same enabled origin and starting route. Observe user activity before detection in a bounded on-device session buffer. Create a persistent shortcut after Save.

1. Accept trusted top-level events that passed the privacy gate. Collapse eligible typing into one committed input step on debounce or blur and deduplicate navigation checkpoints by document and route. Drop extension UI and run-generated activity.
2. Start a fresh activity block after a longer idle gap, explicit task interruption, unsupported action, or leaving the enabled scope. Retain a directly observed same-origin destination as a sequence checkpoint. Use fixed route normalization and canonical target keys. Ignore timestamps and volatile selector details in matching. Include approved input literal identity so different filter values cannot be merged into one shortcut.
3. Evaluate contiguous windows at observable end boundaries. Start with 3–12 steps, a 20-second idle boundary, a 30-minute learning window, and 100 recent eligible events per active tab. These are proposed test defaults. Tab closure clears the tab's active block and buffers. An observed navigation/reset back to a known starting route can close a block sooner.
4. Index by origin, start route, and ordered normalized signature. Count distinct, non-overlapping occurrences ending at valid boundaries. For competing viable candidates on the same third occurrence, prefer the longest supported sequence, then use a stable signature tie-breaker. Dedupe against existing shortcuts and pending/dismissed suggestions.
5. Offer a suggestion when the count reaches three. Time-based finalization must survive worker suspension via a future event or a supported browser scheduling mechanism. Close the loop in the demo fixture with explicit route reset boundaries and verify any delayed idle prompt separately.

Example · Open Reports → choose a supported “Last 7 days” input → apply filter → inspect the report. Return to the starting route and repeat twice. The third completed match qualifies. A different filter value, intervening sensitive action, or duplicate event ID cannot serve as a matching occurrence.

Limit both per-tab history and total session storage. On startup or write, evict expired entries and use oldest-first eviction for pressure. Capture only enough selector information to support matching and replay. Review false positives (such as generic menus) and false negatives (such as renamed controls) using synthetic fixture traces.
