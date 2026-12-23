# Architecture

## Current build · 1.0.0

| Part | Files | Job |
| --- | --- | --- |
| Page script | `src/content/` | Notices actions, finds controls, performs one step at a time, draws the in-page card in a closed shadow root |
| Service worker | `src/background/index.ts` | Checks every sender and message, owns site access, detection and offers |
| Runs | `src/background/replay.ts`, `list-run.ts` | One run per tab, repeats, fallbacks, and a run over a pasted list |
| Library | `src/background/shortcuts.ts` | Saved shortcuts, suggestions, remembered answers, undo, time saved |
| Services | `src/background/reminders.ts`, `sync.ts`, `prefs.ts` | Alarms, Chrome sync, settings, licence and administrator policy |
| Popup | `src/popup/` | This page's shortcuts, search over all of them, questions |
| Dashboard | `src/app/`, `app.html` | Shortcuts, editor, time saved, lists, settings, backup, Pro, welcome |
| Shared rules | `src/shared/` | Types, validation, matching, schedule, import and export, sync merge. No browser calls, so unit tests cover them |

The page script registers for enabled hosts only. Chrome drops that registration on an extension update, so the worker
registers it again and injects open tabs. The copy left from the old version notices it is cut off and stops listening.

Pro checks live in the worker, not the interface. `billing.config.json` decides whether Pro is locked: with no
organization and checkout link, everything is open.

The sections below record the original design and phases.

The proposed MV3 build has four boundaries. The isolated content script observes trusted user events, sanitizes them before messaging, owns DOM targeting and executes one authorized action at a time. The service worker validates senders, owns permissions and storage, detects candidates, and coordinates replay. React renders the popup plus injected prompt and progress UI. Shared TypeScript modules define schemas and pure matching logic.

| Boundary | Ownership |
| --- | --- |
| Content script | Top-level page lifecycle, privacy gate, eligible event capture, target resolution, action results and highlights |
| Service worker | Per-site enablement, per-tab activity, deduplication, candidate state, saved CRUD, run lock and cursor |
| Popup and in-page UI | Explicit user choices, preview, progress, dismissal, cancellation and recovery |
| Chrome extension storage | Durable settings/shortcuts and session-scoped observations/run state |

Use exact enabled http(s) origins as site boundaries (0.3.0: any ordinary site the user enables, through optional `http://*/*` and `https://*/*` requested per host). Require `storage` and `scripting` for the proposed dynamically registered content script. Request narrowly scoped optional site access after a user gesture. Inject into the current eligible tab once and register for later documents, using an idempotent content-script handshake. Handle revocation and disablement in both script and worker. A popup closes independently of a run.

For navigation, send a sanitized route observation from the active top-level document and detect full document changes through a new content-script handshake. For supported SPA transitions use a bounded route observer plus browser navigation signals supported by the chosen implementation. Treat a click-induced route change as an expected checkpoint. Bind step dispatch to tab, origin, and current document. A full navigation invalidates old-document acknowledgments unless they can be tied to the in-flight step. Unsupported navigation stops the run.

Register worker listeners at startup. Rehydrate state as needed and serialize writes to each tab and shortcut record. Store dispatch intent before sending an action and preserve run state across worker suspension. If a worker or document interruption leaves a dispatched action uncertain, stop and report uncertainty. Keep content listeners passive where possible, debounce eligible edits, and tear down wait observers and timers on exit.

Chrome platform references · [Service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) · [Storage API](https://developer.chrome.com/docs/extensions/reference/api/storage) · [Optional permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions) · [Scripting API](https://developer.chrome.com/docs/extensions/reference/api/scripting)

## Phase 2 implementation

The toolbar action uses `activeTab` to identify the tab the user opened. The popup requests optional access to the loopback host. Chrome's grant covers all ports on that host. The worker and content-script handshake enforce exact-origin consent before capture. Approved synthetic control IDs and route templates are defined in [capture.ts](../src/shared/capture.ts). The script attaches only to top-level documents and stays disabled for other ports unless separately enabled.

The worker handles the initial document, same-document route updates, and foreground activation through browser metadata and content-script announcements. The route key contains no query or fragment. The [privacy specification](PRIVACY.md) applies before data crosses the extension message boundary.
