# Level 1: Pro features ($9 once, lifetime)

## Status in 1.0.0

| # | Status | Notes |
| --- | --- | --- |
| 1.1 | Built | Search lives in the popup, so it works on every tab |
| 1.2 | Built | Measured from the three repeats. Shows nothing rather than a guess when there is no measurement |
| 1.3 | Built | Backup file, share codes, preview before import |
| 1.4 | Built | Up to 200 lines. Pauses on the first line that does not finish |
| 1.5 | Built | Per shortcut for choices, per field for text |
| 1.6 | Built | Notification only |
| 1.7 | Built | Asks in the page card |
| 1.8 | Built | Duplicate, pin a choice, merge |
| 1.9 | Built | Folders and tags |
| 1.10 | Owner | Needs a support address. GitHub issues until then |

The original plan follows.

The free version stays complete: detect, suggest, save, run, variables, repair and handoff. Pro adds speed and
volume for people who live in admin panels. No Pro feature may weaken a privacy rule.

| # | Feature | What the user gets | Engine work |
| --- | --- | --- | --- |
| 1.1 | **Instant-run palette** | Alt+Shift+K opens a search box over every shortcut on every site; Enter runs it | Command palette page; opens the start page first if needed and asks before navigating |
| 1.2 | **Time-saved dashboard** | "You saved 3 h 12 min this month" from run counts × measured manual time | Store a per-shortcut median manual duration from the three learning repeats (durations only, no content) |
| 1.3 | **Export and import shortcuts** | A JSON file to back up or move to another computer | Versioned file; import validates with `parseShortcut`; show every step before saving |
| 1.4 | **Run over a list** | Paste a list (order numbers, emails) and run the shortcut once per line | Text values live in memory only; stop on the first uncertain row; show a per-row result table |
| 1.5 | **Remembered answers (opt-in)** | Pre-fill the last choice for a question | Choices only, never typed text, unless the user ticks "remember this text" per field |
| 1.6 | **Scheduled reminders** | "Every Monday 9:00, remind me to run Weekly report" | Notification only; it never runs by itself |
| 1.7 | **Run on page open (ask first)** | When the start page opens, offer the shortcut in a small card | Uses the existing in-page card; never auto-runs |
| 1.8 | **Multiple variants per task** | Two different ways of doing the same job stay separate shortcuts | Variant key beyond the masked shape; UI to merge |
| 1.9 | **Folders and tags** | Organise many shortcuts | Local only |
| 1.10 | **Priority support and early builds** | Email support | Needs a support address and a policy |

Gate: Pro checks a local license (see level 2). If the license check fails or is offline, Pro features keep
working for already-activated installs; nothing free is ever locked.
