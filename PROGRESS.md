# ClickSaver progress

Updated December 23, 2026 in Lahore. Current build: `1.0.0+366c2000d524`, live on the website. See the [implementation plan](IMPLEMENTATION_PLAN.md) for phase exit criteria and [Manual TODO](MANUAL_TODO.md) for owner actions.

## Release 1.0.0 · Product release · Live on the website

Owner request, December 23: turn the hackathon build into a product, starting with everything in `Later/`. What was built, left to
the owner or not built is listed item by item in [Later](Later/README.md). Choices are in [Decisions](Docs/DECISIONS.md#release-100--december-23).

- [x] Quick wins 0.1–0.13 and Pro features 1.1–1.9.
- [x] Repeats, missing-step choices, proposed controls, frames, web components, key combinations and tasks across two sites.
- [x] Dashboard, welcome page, dark theme, bundled fonts.
- [x] Backup, share codes, Chrome sync, administrator policy, licence activation (locked off until a shop is configured).
- [x] Ten-page website with privacy, terms, changelog, support, recipes and a practice site.
- [x] Store listing, launch posts, store images, guide to selling Pro.
- [ ] Owner steps in [Manual TODO](MANUAL_TODO.md): own check, store, payments.

Evidence · December 23, `1.0.0+366c2000d524`, Chrome 158.0.8127.108, Node 22.24.0.

| Check | Result |
| --- | --- |
| Types and unit tests | Clean; 38 of 38 pass |
| Browser suites on Chrome | 38 of 38 pass, eight files |
| Browser suites on Microsoft Edge | 38 of 38 pass on the same build |
| Release archive in a clean profile | Pass. The ZIP hash matches `RELEASE.json`, and rebuilding gives the same build ID |
| Website, ten pages at two widths under the production headers | Pass. The served ZIP is the release ZIP |
| Live: download from the website, then two public practice sites | Pass, three runs in a row (Selenium web form, Playwright TodoMVC) |
| Production, <https://clicksaver123xyz.vercel.app>, after the push to `main` | Pages, security headers and film respond. The downloaded ZIP has the release hash. Installed in a clean profile, it learned, saved and ran the practice report (5 of 5), and **Check for updates** found the latest version. No page errors |

Found and fixed while testing:

- After an extension update, the old page script threw “Extension context invalidated” into open pages. It now stops quietly, and a test covers the update.
- A finished run's card came back over a new suggestion, and followed the tab to other sites. A new suggestion now closes it. Covered by the loop test.
- The live form test failed in 4 of its first 6 runs. In both failures where the form was logged, it had received one tick instead of two, matching what ClickSaver recorded: the test clicked while the page was still scrolling. The test now scrolls first and checks that each box is ticked.

Not tested · Chrome's own permission dialogs, a real notification on screen, sync between two computers, a purchase or licence key
with Polar itself, administrator policy from a real admin console, sites behind a login, Brave and Arc. Screen reader use was not
tried by hand. No outside user has tried 1.0.0. The demo film shows 0.3.0.

## Phase 1 · MV3 scaffold and reporting fixture · Complete

- [x] Scaffold the Manifest V3 extension with TypeScript, Vite, and React.
- [x] Wire the toolbar popup to a service worker health check.
- [x] Add the local synthetic reporting workflow and reset navigation.
- [x] Document a separate development profile and automate the clean-profile smoke test.
- [x] Verify the build loads, the popup displays the worker response, and the fixture filters to **Inbox volume**.

Evidence · `npm test` passed on Chrome 158.0.8127.37, Node 22.15.0, and Vite 7.3.8. Build version 0.1.0.

## Phase 2 · Site consent and sanitized capture · Complete

- [x] Add per-origin enablement and disablement to the popup.
- [x] Add optional site permission, dynamic top-level injection, and permission revocation cleanup.
- [x] Capture approved clicks, committed fixed-value selections, and full and same-document navigation.
- [x] Add privacy boundaries for unsupported or sensitive actions and strip unapproved route details.
- [x] Store ordered transient observations with per-tab and global caps, expiry, and cleanup.
- [x] Verify ordered capture, private route and field canaries, cross-port isolation, buffer bounds and expiry, disablement, and external revocation in Chrome.

Evidence · `npm test` passed on Chrome 158.0.8127.37. The [browser test](tests/browser-smoke.test.mjs) loaded the unpacked extension in a fresh temporary profile and used the actual toolbar popup. It pre-authorized loopback access in Chrome settings. The native Allow/Deny dialog check is in [Manual TODO](MANUAL_TODO.md). Capture covers the synthetic loopback reporting fixture for CS-01 and CS-06 groundwork.

## Phase 3 · Replay engine and recovery · Complete

- [x] Define the saved-step contract and seed a synthetic shortcut for replay testing.
- [x] Implement unique target resolution and bounded, cancelable waits.
- [x] Bind action dispatch to one tab, document, origin, and run.
- [x] Handle route checkpoints, missing targets, ambiguity, cancellation, and interrupted dispatch.
- [x] Verify a delayed target succeeds and uncertain actions never cause duplicate effects.

Evidence · December 13, build 0.1.0, Chrome 158.0.8127.108. [Replay test](tests/replay.test.mjs) seeds a five-step shortcut and runs it from the toolbar popup against fixture modes stored in tab session storage.

| ID | Reproduction | Observed result |
| --- | --- | --- |
| CS-04 | Run while on Reports instead of the workspace | Rejected as `wrong-start`. Popup shows **Go to start page**, which opens `/` |
| CS-04 | Apply button appears 1.5 s late. Second Run sent during the run | Run completed 5 of 5 steps in order. Filters Last 7 days and Support, **1 matching report**, one submit. Second Run rejected as `busy`. Popup closed during the run |
| CS-05 | Apply button missing, duplicated, or disabled | Stopped at step 5 with `missing`, `ambiguous`, or `disabled`, 4 of 5 complete, zero submits. In-page status names the pending step. Only the unique disabled target is highlighted |
| CS-05 | Cancel while waiting 4 s for the target | Run canceled. The button appeared later and was not clicked |
| CS-05 | Terminate the service worker while the step waits | Restarted worker marks the run `interrupted`, reason `restarted`. Popup says the action may have already happened. Zero submits and no resumption |
| CS-05 | Send the same action ID twice to the page | One `done`, one refused as `uncertain`, one submit |
| CS-06 | Store a record with an unknown schema version | Popup reports one unreadable shortcut. The record stays in storage |

## Phase 4 · Detection and shortcut management · Complete

- [x] Count three independent completed occurrences without counting replay or overlaps.
- [x] Show a dismissible suggestion with an ordered step preview.
- [x] Save a shortcut once and persist it across extension and browser restarts.
- [x] Add Run, inspection, and Delete to the popup.
- [x] Verify the full capture → detect → save → run → delete workflow.

Evidence · December 13, build 0.1.0, Chrome 158.0.8127.108. [Detection unit tests](tests/detect.test.mjs) cover the matcher. The [loop test](tests/loop.test.mjs) drives the workflow with trusted keyboard and mouse input in a temporary profile.

| ID | Reproduction | Observed result |
| --- | --- | --- |
| CS-02 | Unit traces: two and three repeats, a different date literal, an interrupting boundary, another origin, a 20 s idle gap, a second tab, a reset key | Zero suggestions after two and one after three. Each disqualifying trace yields none. Occurrences share no event IDs |
| CS-02 | Perform the chore twice, then a third time, in Chrome | No prompt after two. One in-page prompt after the third return to the workspace, “Reports: Last 7 days, Support”, 5 steps. The return click is excluded, and the page keeps focus |
| CS-03 | Save in the page, then send Save again from the popup | One stored shortcut, `true` both times. Popup lists it with ordered details. A fourth manual repeat creates no second suggestion |
| CS-04 | Run the saved shortcut from the popup | Completed 5 of 5, **1 matching report**. Replayed clicks and inputs add zero observations to the learning trace |
| CS-03, CS-06 | Close and relaunch Chrome with the same profile, Delete with confirmation, relaunch again | Shortcut listed after restart and session trace empty. After Delete, storage is `[]` and the popup shows none after another restart |

Coverage limits · Suggestions close on a return to the starting route. The 20-second idle boundary discards an open sequence but does not trigger a delayed prompt. Puppeteer does not keep a developer-loaded extension across relaunch, so the restart check reloads the same unpacked build, with the same path-derived ID, into the persisted profile. A failed-write retry is not yet automated. Correction, December 13: this line earlier said consequential-action handoff was implemented; a source check found no handoff in 0.2.0. It was built and tested in 0.3.0, below. Escape dismissal and focus restoration were automated in Phase 6. The fixture has no consequential actions. Detection and replay are certified only for the synthetic loopback reporting workflow.

## Phase 5 · Real-user testing and iteration · Closed, descoped by owner

Owner decision, December 13: no outside tester sessions for the Buildathon entry. The owner's own check in Chrome stands in for them. Phase 5's exit criteria of three observed sessions, matched benchmarks and a tester-driven fix were not met, so the submission must not claim them.

- [x] Prepare consent materials and the session kit. The [tester kit](Docs/TESTER_KIT.md) has a recruitment message, consent note, task sheet, session script with counting rules, observation log and trial log. `scripts/benchmark-summary.mjs` turns `research/trials.csv` into matched tables, with a [unit test](tests/benchmark-summary.test.mjs). Build 0.2.0 supports only the synthetic fixture, so no sandbox workflow is in scope. December 13: `npm test` passed 25 of 25 with the new test. The kit stays for post-event testing.
- [x] Owner check in a visible Chrome window, December 13, build 0.2.0 from `dist/`, Chrome 158.0.8127.108, fresh profile. The owner loaded the unpacked extension, enabled the fixture and saw the suggestion card after the third repeat, as reported by the owner.
- Descoped: three or more observed tester sessions, matched manual and assisted measurements, and a tester-driven fix with rerun. The only iteration evidence is the Phase 6 keyboard dropdown fix, found by an automated test.

## Phase 6 · Polish, packaging, and submission · In progress

- [x] Review accessibility, error states, and final privacy and recovery acceptance checks.
- [x] Freeze a versioned ZIP and verify clean-profile installation.
- [x] Prepare reviewer instructions, contribution and reuse disclosures, and the demo. Instructions, the credits draft and the demo script are ready. Marked done by the owner December 13, covering the owner confirmation and the recording.
- [x] Verify Devpost requirements, eligibility, cutoff, and link visibility. Requirements, cutoff and judging checked December 13 (see [Buildathon](Docs/BUILDATHON.md)); GitHub and the website are public. The owner reports joining the hackathon on December 13.
- [ ] Submit after owner authorization and record the receipt and Lahore timestamp.

Evidence · December 13, release candidate `0.2.0+fcf4cc52c63e`, Chrome 158.0.8127.108, Node 22.15.0. `npm run release` passed: 20 tests, packaging, then archive verification.

| ID | Reproduction | Observed result |
| --- | --- | --- |
| CS-03 | Three keyboard-driven repeats of a second workflow, focus the in-page Save button from a page control, press Escape, repeat once more | Prompt closes, focus returns to **Open reports**, suggestion `dismissed`, still one shortcut, and no second prompt |
| CS-02 | Arrow through Queue options with the keyboard. Found by the new automated check | Before the fix, each option passed became a step, “Reports: Last 7 days, Support, Operations”, which could never match a mouse user's repeats. [detect.ts](src/shared/detect.ts) now keeps only the final value for consecutive changes to one dropdown, with a unit regression test |
| CS-05 | Popup on a disabled site | Run is unavailable and the popup explains how to enable it |
| CS-06 | Source scan for logging, `innerHTML` and `eval` | None in `src/` or the fixture |
| Release | `npm run package` twice, extract with PowerShell `Expand-Archive`, compare to `dist/` | Identical SHA-256 both times. The extracted extension matches `dist/` byte for byte |
| Release | [Package test](tests/package.test.mjs): verify hashes, extract both archives, serve the fixture with the bundled server, fresh profile | Popup reports v0.2.0. Enable, three repeats, in-page Save and Run complete 5 of 5. The fixture server returns 404 for a traversal path |

Coverage limits · The dropdown fix came from an automated test, not a tester. Failed-write retry is still untested; handoff arrived in 0.3.0. The archive check uses headless Chrome with a pre-authorized host, so a visible-window run of [Reviewer instructions](Docs/REVIEWER.md) is in [Manual TODO](MANUAL_TODO.md). The build has no toolbar icon, which is acceptable for review but needed for a store release. 0.2.0 was superseded by 0.3.0 the same day at the owner's request.

## Release 0.3.0 · Real sites, variables, repair, redesign and website · Verified on the fixture

Owner request, December 13: make it launch-ready and free for the event. See [Decisions](Docs/DECISIONS.md#release-030--december-13).

- [x] Any http(s) site the user enables: optional `http://*/*` and `https://*/*`, requested per host, consent per exact origin, one dynamic content script whose matches follow the enabled origins. Revoking access disables the origin.
- [x] Targets by role and accessible name with stable ID, test ID and context tie-breakers. Labels with emails or 6+ digits refused. Routes normalise IDs to `:id`, drop queries.
- [x] Capture of clicks, dropdowns, checkboxes and radios, text fields (field only, never the value), Enter, and navigation. Private fields still end the sequence.
- [x] Smart variables: differing dropdown choices become chip questions; text steps ask each run. Values are validated and held in memory only.
- [x] One-click repair: **Fix this step** → point → **Continue run**, resuming once from the stopped step.
- [x] Risky-click handoff: pay, buy, checkout, delete, remove, send, transfer, publish and similar are highlighted, never clicked.
- [x] Idle close: an 8 s pause ends a task that doesn't return to its start page.
- [x] Shortcut records v2 with run and repair counts; v1 records migrate.
- [x] Redesigned popup and in-page card (ink and lime), new icon at 16–128 px, Alt+Shift+K opens the popup with Run focused.
- [x] One-page website in `web/`: animated demo, install steps, privacy ledger, pricing (Free now, Pro $9 lifetime not on sale), FAQ. Serves the release ZIP with its SHA-256. Strict CSP, no forms or analytics.
- [x] `Later/` backlog from quick wins to advanced, plus parked ideas.
- [x] Owner real-site check and visual review. December 13, build `0.3.0+ecfd8fccfaa9`: the owner tested it and reports it works, as reported by the owner.
- [x] Vercel deploy, December 13 at the owner's request: <https://clicksaver-theta.vercel.app>. Checked: page 200 with no console errors; CSP, HSTS and nosniff headers present; `/downloads/clicksaver-0.3.0.zip` served as an attachment with SHA-256 `ecfd8fcc…048a`, equal to `RELEASE.json`. Later that day the owner replaced the project with `clicksaver123xyz`, connected to GitHub `main`. The old address now returns `DEPLOYMENT_NOT_FOUND`, and every link in the repo and the video points to <https://clicksaver123xyz.vercel.app>.
- [x] Source pushed to <https://github.com/adilamjad00/ClickSaver>, branch `main`.

Evidence · December 13, `0.3.0+ecfd8fccfaa9`, Chrome 158.0.8127.108, Node 22.15.0. `npm run release` passed: 40 tests in `npm test`, packaging, the clean-profile archive check, then the website build and its 2 checks. `npm run test:live` passed 3 of 3 in a visible Chrome window. (The first freeze, `0.3.0+1ee0c1df63eb`, was replaced after the live test led to clearer shortcut names.)

| ID | Reproduction | Observed result |
| --- | --- | --- |
| CS-01, CS-06 | Fixture chore with trusted input; inspect the trace | Steps recorded as role and name (`link` “Open reports”, `select` “Date range” = 7, …). A pushState to `/account/48213997/canary-route?token=…#…` is stored as `/account/:id/canary-route`, with no ID, query or fragment |
| CS-06 | Password, OTP, card, notes and private fields with canaries | One boundary, no canary in session or local storage |
| CS-02 | Unit traces (11): third repeat, differing Queue → options newest first, boundaries and other origins, 8 s idle close without a return, back-button return, tab independence, reset key, collapsed keyboard dropdown, text step without value, no trace bookkeeping in steps | All pass. The last test guards a bug found during this work: learned steps carried `documentId`, so every learned 0.3.0 shortcut failed validation and Save returned `false` |
| CS-02, CS-03 | Loop test: three repeats, Save in page, popup Save again, fourth repeat; a second workflow that skips Date range, dismissed with Escape | One shortcut, “Reports: Last 7 days, Support”, card text **You did this 3 times**; second suggestion “Reports: Operations” dismissed and not re-offered |
| Variables | Seeded shortcut with a Queue choice and a search text step; a value outside the options; then Operations + “fulfillment” from the popup | Bad value rejected as `values`. Run completes with Queue = operations, 1 matching report. “fulfillment” appears in neither storage area |
| Repair | `renamed` mode; Run; **Fix this step**; click **Run report**; **Continue run** | Stops `missing` with pick roles; the pointing click doesn't submit; run resumes and completes 5 of 5 with exactly one submit; stored step is now “Run report”, `repairs: 1` |
| Handoff | Seeded shortcut ending with **Send report** | Stops `handoff` after 2 of 3 steps, button highlighted, `sendCount` 0 |
| CS-04, CS-05 | Earlier replay checks on a v1 seed (migrated) | Wrong start, delayed target, busy, missing/ambiguous/disabled (now offering **Fix this step** for missing and ambiguous), cancel, worker restart and repeated action ID all behave as in Phase 3 |
| Release | `tests/package.test.mjs` on the extracted ZIP in a fresh profile | Manifest has only optional all-site access and the icons; popup reports v0.3.0; enable, three repeats, Save and Run complete 5 of 5 |
| Live, real site | `npm run test:live`: download the ZIP with the website's own button from `vite preview`, compare its SHA-256 with the hash on the page, extract, install | Hash matches; extension loads from the downloaded copy |
| Live, real site | [Selenium web form](https://www.selenium.dev/selenium/web/web-form.html), three repeats with real keyboard and mouse: Dropdown One/Two/Two, tick Default checkbox, pick Default radio, Submit to the next page | Card after the third return. Learned 5 steps: select “Dropdown (select)” (asks) → check “Default checkbox” → check “Default radio” → click “Submit” → wait for Submitted form. Named “Submitted form: Submit · asks for Dropdown (select)”. Run with **One** chosen in the popup submitted `my-select=1`, both checkboxes on, radio on |
| Live, real site | [Playwright TodoMVC](https://demo.playwright.dev/todomvc/), three repeats: type a todo, Enter, Active filter, back to All | Learned 4 steps: text “What needs to be done?” → Enter → click “Active” → wait for `#/active`. Named “Active · asks for What needs to be done?”. Run with “canary-live-run” typed in the popup added that todo and ended on Active. No typed canary in either storage area |
| Naming | Found by the live test: names read “any Dropdown (select)” and “your What needs to be done?” | Questions now read “· asks for X”, and a detail equal to the page name is dropped. Unit test in [site.test.mjs](tests/site.test.mjs) |
| Website | `tests/web.test.mjs`; local dev server viewed at 1024 px and 375 px | Served ZIP hash equals `RELEASE.json`, only one ZIP served, no forms or trackers. Visual pass in the browser pane: hero, demo loop through suggestion and run, all sections, no horizontal overflow on mobile |

Coverage limits · `npm test` evidence is on the local synthetic fixture. The live test covers two public practice sites without logins; sites behind a login, iframes and complex apps are untested. The live test pre-authorizes the host in Chrome settings, so Chrome's own Allow dialog is still the owner's check. Checkbox and radio capture are covered by unit validation, not a browser test. Repair is covered for a missing control; repairing an ambiguous one is not automated. The website was checked in the in-app browser only, not on Vercel. No outside users have tried 0.3.0.

For each verified result record date in Lahore, build ID, acceptance ID, reproduction, actual result, and the evidence path. Keep research entries anonymized.

## Demo video (December 13, 2026)

- `video/ClickSaver-demo.mp4`: 60 s, 1920×1080, H.264 and AAC, −14 LUFS. Every product shot is the real 0.3.0 build in Chrome on the synthetic reporting site, recorded by `video/capture/capture.mjs`. The recorded run ended `completed 5/5`, the repair run `completed` after one pointed fix, and the handoff run `handoff` with `sendCount 0`.
- The source is in `video/film` (HyperFrames): 11 scenes, the CC BY music bed "Happy Beats / Business Moves Vol. 10" by Sascha Ende, a Kokoro narration, and sound effects on the clicks and cuts. `hyperframes check` passes with 0 errors. The remaining warnings are on the terminal lines, which work as texture.
- The website shows the film in a "Watch it work" section after the stats. The file is served from `web/public/video/` with a poster frame and `preload="none"`. Checked on the dev server at 1280 and 375 px wide: it loads as 60 s at 1920×1080, and nothing scrolls sideways.
- Not checked by ear. The mix was measured (sound present for the whole film, −14 LUFS), not heard. The owner should listen before uploading.
