# Data and internal interfaces

## Current contract · 1.0.0

Shortcut records are version 3, defined in [shortcut.ts](../src/shared/shortcut.ts), with 3–25 learned steps. Versions 1 and 2
are migrated on read. Records that fail validation are kept and shown as unreadable, never run.

| Key | Area | Holds |
| --- | --- | --- |
| `shortcutsV1` | local | Saved shortcuts, in the user's order |
| `captureOriginsV1` | local | Sites the user turned on |
| `settingsV1`, `licenseV1`, `syncStatusV1` | local | Settings, an activated key, the last sync result |
| `answersV1` | local | Answers the user asked to remember, by shortcut |
| `statsV1` | local | Runs and time saved per day |
| `deletedV1` | local | Recently deleted records for Undo, and markers so sync does not bring them back |
| `captureTraceV1`, `suggestionsV1` | session | Recent actions and suggestions |
| `runsV1`, `listV1`, `documentsV1`, `offersV1`, `pausedV1` | session | Active runs, list outcomes, page documents, dismissed offers, pauses |
| `s_*`, `d_*` | sync | One item per shortcut and per deletion, only with sync on |

| Step option | Meaning |
| --- | --- |
| `skip` | Left out of runs |
| `onMissing` | `skip` passes over a missing control, `finish` ends the run early. Without it the run stops |
| `fixed` | A dropdown question pinned to one value |
| `origin` | The step happens on another enabled site |
| `loop` on the shortcut | Repeats a range `until` its first control is gone, or for `each` control with the same label, up to 100 rounds |

Message names are handled in [index.ts](../src/background/index.ts), and the shapes the pages receive are in
[messages.ts](../src/shared/messages.ts). Messages from extension pages and from web pages go through separate handlers.
A web page can only observe, answer its own card, and fix or cancel its own run.

The sections below describe earlier versions.

Schema v1 is proposed. All runtime envelopes receive structural and context validation. Version durable records so upgrades can preserve supported data and show a recoverable error for unknown versions.

| Record | Fields and invariants |
| --- | --- |
| Step | `click`, `input`, or `navigation`, ordered position, safe route key, and bounded target description for DOM actions. Candidate timestamps are local and ephemeral. |
| Target | Bounded stable ID, accessible name, safe visible label, tag and structural path where available. Text and hints pass through the privacy filter. Input targets use safe semantic or structural descriptors. |
| Input | An approved replay literal selected from a nonpersonal fixed value set. Reject arbitrary text in the MVP baseline. |
| Shortcut | Schema version, generated ID, origin, starting route, display name, ordered steps, creation time and source fingerprint. |
| Occurrence | Event IDs, timestamp range, origin, tab, start route, ordered normalized signature, and end boundary. Overlapping event IDs cannot count twice for a signature. |
| Run | Run ID, tab, origin, shortcut ID, step cursor, expected document/route, stage, and in-flight action ID where applicable. |

Use `chrome.storage.local` for versioned shortcuts and consent/settings. Keep it accessible to trusted extension contexts and have the worker mediate content-script access. Use `chrome.storage.session` for bounded observations, suggestion state, dedupe markers and in-progress runs. A browser restart clears session data. Deleting a shortcut also invalidates pending operations that reference it. Clearing learning data removes candidate buffers without removing saved shortcuts. A failed durable save leaves the suggestion retryable with the same idempotency key.

| Message | Route | Result |
| --- | --- | --- |
| `PAGE_READY`, `OBSERVE_STEP` | Top-level content → worker | Current document handshake or validated observation acknowledgment |
| `LIST_SHORTCUTS`, `ENABLE_SITE`, `DISABLE_SITE` | Extension UI → worker | Applicable shortcuts or updated permission state |
| `SHOW_SUGGESTION` | Worker → matching content | Eligible origin and candidate ID rendered once |
| `SAVE_CANDIDATE`, `DISMISS_CANDIDATE` | Authorized UI → worker | Durable shortcut ID or dismissal status |
| `RUN_SHORTCUT`, `CANCEL_RUN`, `DELETE_SHORTCUT` | Authorized UI → worker | Run or mutation acknowledgment |
| `EXECUTE_STEP`, `STEP_RESULT`, `RUN_STATUS` | Worker ↔ bound content | Run ID, step index, action ID, and structured outcome |

Derive tab/frame/document identity and origin from Chrome metadata and current tab state. Never take those claims from a content payload alone. Check expected message direction, state, payload size, and command IDs. Keep error responses to structured reasons without raw page data.

## Phase 2 capture contract

The worker stores exact enabled origins in local storage under `captureOriginsV1`. The content script checks consent with `CAPTURE_READY` before installing listeners. It sends `OBSERVE` with an approved route key or null, a fixed action ID, and an approved selection value when applicable. Sensitive or unrecognized actions use an anonymous boundary. The worker matches the route to Chrome metadata and stamps the event with browser-derived origin, tab ID, document ID and local receipt time.

The trace is worker-owned in session storage under `captureTraceV1`. Observations expire after 30 minutes for matching. The worker discards expired entries on trace updates and clears matching data on disablement, revocation or tab closure. The trace holds up to 100 observations per tab and 500 overall. It resets on browser restart. Later phases can evolve this temporary schema alongside pattern detection.

## Phase 3–4 replay and shortcut contract

Saved shortcuts are schema v1 records in local storage under `shortcutsV1`, defined in [shortcut.ts](../src/shared/shortcut.ts). Each holds an ID, exact origin, starting route, generated name, 1–12 steps, creation time, a SHA-256 fingerprint of the workflow signature and the source suggestion ID. Steps reuse the capture vocabulary: approved click IDs, approved input literals and route checkpoints. Records that fail validation are kept and reported in the popup as unreadable. Step labels and names come from extension-owned tables, not page text.

Session storage holds `suggestionsV1` (pending, dismissed, saved or deleted per workflow signature, up to 50), `runsV1` (one run per tab) and `documentsV1` (the tab's current consented document ID, so a suspended worker can still bind a run). Observations gain a random `id`. During a run the worker drops that tab's observations and brackets the run with boundaries.

| Message or port | Route | Result |
| --- | --- | --- |
| `LIST_SHORTCUTS`, `RUN_SHORTCUT`, `OPEN_START`, `CANCEL_RUN`, `CLOSE_RUN`, `DELETE_SHORTCUT` | Popup → worker | Site library and run view, `{ ok, runId }` or `{ ok: false, reason }`, or a mutation boolean |
| `SAVE_CANDIDATE`, `DISMISS_CANDIDATE` | Popup or consented page UI → worker | Boolean. Save is idempotent per suggestion ID and fingerprint |
| `UI_STATE`, `CANCEL_RUN`, `CLOSE_RUN` | Consented content → worker | Current run and pending suggestion views for the sender's tab and origin |
| `SHOW_SUGGESTION`, `RUN_STATUS`, `PING` | Worker → content, frame 0 | Rendered as text. `PING` returns the route once listeners are ready |
| Port `clicksaver-step` | Worker → content bound by `documentId` | One `{ actionId, step, timeout }` in, one `StepResult` out. A closed port before dispatch cancels the action, and a repeated action ID is refused |
