# Testing and evidence

Build a synthetic reporting fixture with same-origin full and SPA navigation, an accessible dropdown, a fixed-value input, a delayed element, duplicate labels, a disabled widget and sensitive fields with synthetic canaries. Candidate real sites are Google Sheets, Shopify or WooCommerce admin, and a ticket tool. Use sandbox data and track the exact workflow as unverified until it passes.

| Requirements | Checks |
| --- | --- |
| CS-01, CS-06 | Enable/disable, permission revoke, private routes, password/OTP/card/sensitive text absence in messages, logs and both stores, deletion and browser restart |
| CS-02 | Zero prompts after two and one after three, origin isolation, overlap and duplicate events, distinct literals, replay and expired traces |
| CS-03 | Ordered preview, dismissal, double Save, failed write retry, durable restore, deletion and keyboard operation |
| CS-04 | Delayed target, order, start route, same-origin reload, popup closure, second Run rejection, worker suspend/restart |
| CS-05 | Missing/ambiguous targets, unsupported synthetic events, stale acknowledgments, mid-run cancellation and post-dispatch interruption, with zero later steps |
| CS-07 | End-to-end capture/detect/save/run, actual research finding, matched before/after benchmark and repeatable fix |

Run sessions with the [tester kit](TESTER_KIT.md). Recruit five to ten candidates from university contacts, Discord or WhatsApp to get three to five observed sessions. Get recording consent separately, anonymize participant IDs and use a clean profile. Observe users completing the task before intervening. Capture actual failures and repeat the same task after a fix. Keep raw recordings private and share only consented, redacted clips.

For each trial record date, build ID, Chrome version, participant ID, task, manual or assisted mode, click count, elapsed seconds, expected/actual results and failure reason. Start the clock at the first task action and stop at verified completion. Include popup, Run and handoff clicks in assisted counts, and report first-time enabling, learning and saving separately. Report attempted and completed runs, matched click and time deltas, and actual tester observations in [Progress](../PROGRESS.md). Use the narrowest verified workflow coverage for release claims.

## Automated reporting capture

Run `npm test` to validate the unpacked build in a new Chrome profile. The test pre-authorizes loopback access through Chrome settings, then uses the actual toolbar popup for exact-origin opt-in and disablement. The initial native Allow/Deny dialog has a separate owner check in [Manual TODO](../MANUAL_TODO.md).

## Automated replay and loop checks

`npm test` also runs [detection unit tests](../tests/detect.test.mjs) and [site and contract tests](../tests/site.test.mjs) through Vite, the [replay test](../tests/replay.test.mjs) and the [loop test](../tests/loop.test.mjs). Three files run at a time. The replay test seeds a shortcut and sets fixture modes through `sessionStorage` key `clicksaver-fixture-mode`: `delayed:<ms>`, `missing`, `disabled`, `duplicate` or `renamed` (Apply becomes **Run report**, for repair). Reports also has a **Search reports** box for text questions and a **Send report** button, counted in `document.body.dataset.sendCount`, for the risky-click handoff. The fixture counts submissions in `document.body.dataset.applyCount`. The loop test uses a temporary persisted profile for the restart check and covers Escape dismissal and focus restoration through DevTools focus plus a real key press. `npm run verify:package` repeats the loop against the extracted release archives. The in-page UI is a closed shadow root, so tests read and click it through DevTools DOM piercing with real mouse input.

`npm run test:live` needs internet and is not part of `npm test`. It serves the built website with `vite preview`, downloads the ZIP through the page's button, checks the hash, installs the downloaded copy in a visible Chrome window, then learns and runs a task on Selenium's public web form and on Playwright's TodoMVC demo. Set `CLICKSAVER_HEADLESS=1` to hide the window. The sites are public automation practice pages; never point it at a site with real accounts.

## Added in 1.0.0

| File | Covers |
| --- | --- |
| `tests/shared.test.mjs` | Editing, schedules, lists, import and share codes, sync merge, time saved, licence calls against a fake server, policy |
| `tests/engine.test.mjs` | Both kinds of repeat, limits, changing lists, missing steps, proposed controls, web components, frames, keys, two sites |
| `tests/product.test.mjs` | Popup search, questions, rename, order, skip, pause, run over a list |
| `tests/dashboard.test.mjs` | Offer, reminder, backup, share, settings, and every page without errors |
| `tests/restart.test.mjs`, `tests/update.test.mjs` | Shortcuts survive a restart; open tabs keep working after an extension update |
| `tests/web-pages.test.mjs` | Ten website pages at two widths under the real security headers, with links and practice tasks |

Not automated: Chrome's own permission dialogs, a real notification appearing, sync between two real computers, and a purchase.
