# Level 0: quick wins

Small, low-risk work. Each should take under a day and needs no new permission.

| # | Item | Why | Notes |
| --- | --- | --- | --- |
| 0.1 | **Rename a shortcut** inline in the popup | Auto names like "Reports: Last 7 days, Support" are good but not personal | Store as `name`; keep the auto name as fallback |
| 0.2 | **Reorder shortcuts** (drag or move up/down) | Alt+Shift+K focuses the first one, so order matters | Keyboard-accessible move buttons, not drag only |
| 0.3 | **"Last run" time in the list** | The list already shows "ran 14×" and "fixed 2×"; a last-run time helps spot stale shortcuts | Store `lastRunAt` beside `runs` |
| 0.4 | **Empty-state animation** in the popup | The first-run popup is the weakest screen | Show the three-dot "repeat" illustration from the website |
| 0.5 | **Undo after delete** for 5 seconds | Confirm-delete is safe but slow | Keep the record in memory until the timer ends |
| 0.6 | **Toolbar badge** with suggestion count | People miss the in-page card if they look away | `chrome.action.setBadgeText`, cleared on open |
| 0.7 | **Settings page**: repeat threshold (3 default, 2–5) and idle close time | Power users want faster learning | Keep 3 as the default; threshold applies to new patterns |
| 0.8 | **Dark popup theme** following the system | Polish | Tokens already in `popup.css` |
| 0.9 | **"Pause on this site for 1 hour"** | Lighter than disabling the site | Session-only flag |
| 0.10 | **Better start-page hint**: open the start page in a new tab | Today "Go to start page" reuses the tab | Ask first; never for `:id` routes |
| 0.11 | **Per-step "skip" toggle** in "Show steps" | Remove a step that was noise | Needs a re-signature so duplicates still match |
| 0.12 | **Keyboard: number keys run shortcuts 1–9** in the popup | Faster than Tab-Enter | Show the number next to each Run button |
| 0.13 | **Website: dark mode and a short screen recording** | The hero demo is animated HTML; a real recording builds trust | Record on the fixture site, not a real account |
