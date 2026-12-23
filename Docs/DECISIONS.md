# Decisions and open questions

| Proposed baseline | Reason |
| --- | --- |
| Bounded session observations, persistent shortcut only on Save | Detection needs temporary evidence and persistence needs user choice |
| Enabled exact origin, single top-level tab | Establishes the site boundary and gets one reproducible workflow working |
| Approved nonpersonal fixed inputs | Arbitrary inputs and selector text can leak personal context |
| Stop, then optional target highlight | A missing or ambiguous target has no safe highlight. Automatic retry can duplicate effects. |
| Step inspection and Delete in MVP, rename optional | User control requires inspecting and removing saved data |
| Three completed repeats, tune other matcher limits with evidence | Preserves the core promise and makes detection testable |
| Synthetic report fixture before sandbox candidates | Provides a repeatable baseline for functional and privacy checks |

Confirm three target workflows, available testers, final name, Chrome minimum version, Devpost cutoff and eligibility, and whether any reused code needs disclosure. The original brief is the reference for product intent. Record approved changes here and update the affected acceptance criteria.

| Risk | Response |
| --- | --- |
| Dynamic DOM and blocked synthetic events | Certify workflows individually and hand over when resolution or execution is uncertain |
| Slow pages and noisy suggestions | Bound and debounce capture, instrument synthetic tests, and tune with observed false positives and misses |
| Leakage through route or selector metadata | Gate before messaging, inspect canaries and clear temporary data on disablement |
| Limited time and unavailable testers | Book sessions early, deliver one complete path, and cut optional features first |
| Overstated originality or breadth | Show automatic detection and publish observed workflow evidence |

## Phase 3–4 implementation choices · December 13

| Choice | Reason |
| --- | --- |
| An occurrence ends when the user returns to its starting route. A trailing reset click is excluded from the shortcut | Gives the demo loop an observable end boundary. Boundaries, idle gaps over 20 s and origin changes discard an open sequence. A delayed idle-triggered prompt is not built |
| The in-page prompt and run status use plain DOM in a closed shadow root, not React | Keeps the injected script at a few kilobytes and out of reach of page script. The popup stays React |
| Each dispatched step uses its own port bound to the document | A worker, cancel or document interruption closes the port, so the page never dispatches late. The worker reports an unacknowledged step as uncertain |
| A restarted worker stops any active run and never resumes | Between-step state could be resumed safely, but stopping is simpler and matches the user-control rule |
| Deleting a shortcut resets learning for that workflow | Repeats observed before deletion cannot immediately re-suggest it. Three new repeats can |

## Phase 5 descoped · December 13

| Choice | Reason |
| --- | --- |
| The owner descoped outside tester sessions for the Buildathon entry. The owner's own Chrome check stands in | Owner decision. Phase 5's exit criteria and the tester-driven part of CS-07 are not met. The demo and description claim design counts and the automated-test fix only, never user-study results |
| Release 0.2.0 stays the submission build | Superseded the same day by the owner's 0.3.0 request below |

## Release 0.3.0 · December 13

Owner request: make the product launch-ready and free for the event, with real-site support, smart variables and one-click repair, a redesigned extension and a one-page website.

| Choice | Reason |
| --- | --- |
| Any http(s) site through optional `http://*/*` and `https://*/*`, requested per host on a user gesture, consent per exact origin | Real sites with the same consent model as the fixture. Nothing is injected until the user enables a site |
| Targets are role plus accessible name, with stable IDs, test IDs and the label of the enclosing form, dialog or menu as tie-breakers | Works on sites without fixture IDs and survives layout changes. Personal data in names is refused rather than stored |
| Routes normalise ID-like segments to `:id` and drop queries | Repeats on different records count as the same task, and record IDs never persist. Runs from `:id` pages are not opened automatically |
| Matching uses a masked shape: dropdown values are ignored for counting | Repeats that differ only in a choice still count, and the differing step becomes a question (up to 8 remembered options) |
| Text steps never read the field; runs ask for the text in the popup and keep it in memory only | Keeps the "typed values never persist" rule while making search and form tasks useful |
| An 8-second pause closes a task that doesn't return to its start page | Real tasks rarely end on a reset click |
| Clicks named like pay, buy, checkout, delete, remove, send, transfer, publish or post are handed back, never dispatched | User control over consequential actions; the list errs on the side of stopping |
| Repair is user-pointed, then resumes from the stopped step once | Automatic guessing could press the wrong control. Pointing is one click and keeps the user in charge |
| Shortcut records move to version 2; version 1 records migrate on read | Existing 0.2.0 shortcuts keep working |
| Distribution is a ZIP on the website with Load unpacked; no Chrome Web Store for now | Owner decision: free, no store fee before the event. Store listing is in [Later](../Later/2-LAUNCH-AND-GROWTH.md) |
| Website is static (Vite) on Vercel with self-hosted fonts, a strict CSP and no forms or analytics | Nothing to secure or disclose beyond a static download. Payments come later |
| Pro tier shown as "$9 once, lifetime", marked not on sale | Owner pricing decision; nothing is sold before payments and a license check exist |

## Release 1.0.0 · December 23

Owner request: turn the hackathon build into a product people would pay for, starting with everything in `Later/`.

| Choice | Reason |
| --- | --- |
| Pro stays open until a payment account exists | A locked feature nobody can buy only loses users. The lock switches on from `billing.config.json` |
| Polar for payments and licence keys | Sells worldwide as merchant of record, and its key check needs no secret and no server of ours |
| A licence is checked once and never again | Offline use must not lock a paid feature |
| Nothing that was free in 0.3.0 is Pro | The free loop has to stay complete |
| Palette lives in the popup, not on the page | Works on every tab, including sites that are off, and needs no new permission |
| Reminders and offers ask; they never run | Consent for every run |
| A renamed control may be proposed, not used | Keeps “stop when unsure” while saving the user the search |
| Repeats read controls, not table content | “Once for every Export button” needs no page content |
| “If it is not there” replaces branching on page content | Covers the common case without reading the page |
| Text in lists stays in memory; a restart ends the list | Resuming would need the rows on disk |
| Only named key combinations are learned | A plain key could be typed text |
| Chrome sync instead of our own cloud | No account and no server. Items that exceed Chrome's size limit are skipped and reported |
| Share codes and files instead of team accounts | Works today with nothing hosted. Imports are previewed step by step |
| Version check only when pressed | The extension must not phone home |
| Counts in the browser badge, no usage counts sent | Opt-in telemetry needs a server and a policy. Left for the owner |

### Left out on purpose

| Item | Why |
| --- | --- |
| 3.9 On-device AI naming | Needs a quality test set and Chrome's built-in model, which is missing on many computers. Names from labels work |
| 3.10 Desktop companion | A different product |
| 2.11 Firefox port | Separate build, testing and store |
| 2.6 Waitlist, 2.9 usage counts | Need a form provider or a server, and a privacy decision by the owner |
| 1.10 Priority support | Needs a support address |
