# Implementation plan

Planning baseline as of December 13, 2026 in Lahore. Progress starts from workspace evidence and tracks the [MVP acceptance criteria](Docs/PRODUCT.md).

| Order | Build slice | Exit evidence |
| --- | --- | --- |
| 1 | Scaffold MV3, TypeScript, Vite and React. Add a local reporting fixture and clean test profile. | Verified December 13. Build loads, popup opens, worker responds, and the fixture filters and resets. See [Progress](PROGRESS.md). |
| 2 | Add per-origin enablement, sanitized observations, fixed input and route checkpoints, and bounded session storage. | Verified December 13. The ordered fixture trace, privacy canaries, exact-origin isolation, storage limits, disablement and revocation passed in Chrome. See [Progress](PROGRESS.md). |
| 3 | Implement resolver, per-step waits, replay coordination and safe cancellation using synthetic shortcuts. | Verified December 13. Delayed target passes, missing, ambiguous and disabled targets stop, and cancel or worker interruption never duplicates an action. See [Progress](PROGRESS.md). |
| 4 | Implement three-repeat matching, prompt, Save, Run, details and Delete. | Verified December 13. Third occurrence suggests once, Save is idempotent, the shortcut survives restart, replay finishes and deletion persists. See [Progress](PROGRESS.md). |
| 5 | Put the loop in front of real testers and verify sandbox workflow candidates. | Closed, descoped by the owner December 13. The tester kit is ready, the owner checked the loop in Chrome, and no outside sessions ran. |
| 6 | Verify accessibility, privacy and recovery. Freeze artifact and prepare demo and submission. | In progress. 0.2.0 was frozen, then superseded by 0.3.0 (slice 7). Reviewer instructions, credits draft and demo script are updated. The demo, the owner disclosures, the Vercel deploy and submission remain. See [Progress](PROGRESS.md). |
| 7 | Owner's launch request: any-site support, smart variables, one-click repair, risky-click handoff, redesigned popup and in-page card, icon, Alt+Shift+K, a one-page website serving the ZIP, and a `Later/` backlog. | Verified December 13 on the synthetic fixture: `npm run release` passes for `0.3.0+ecfd8fccfaa9`, and `npm run test:live` passes on two real public sites. A check on a site behind your own login is an owner step in [Manual TODO](MANUAL_TODO.md). See [Progress](PROGRESS.md). |
| 8 | Owner's product request, December 23: everything buildable in `Later/`, a dashboard, a ten-page website with a practice site, and launch material. | Built and tested for 1.0.0. See [Progress](PROGRESS.md) and the [backlog status](Later/README.md). Publishing, payments and the store are owner steps in [Manual TODO](MANUAL_TODO.md). |

## Remaining time in Lahore

- **December 13.** Start slices 1–3 on a single fixture and line up test sessions.
- **December 14.** Finish the end-to-end loop, hand verified builds to testers, capture iteration evidence and draft the packet.
- **December 15.** Verify event requirements, freeze the smallest verified scope, record the demo and target a morning submission if evidence is ready. The brief’s evening target is the contingency and its event cutoff is unverified.

Drop file import/export, hotkeys, rename and incidental polish first if time slips. Protect one complete tested workflow, privacy controls, safe stop and meaningful testing evidence.

The [original case study](ClickSaver%20Case%20Study.md) starts December 9 with capture, then replay, detection and early testers, user-driven fixes, polish and credits, and a December 15 demo and submission. Its middle days have no specific dates. See the [event packet](Docs/BUILDATHON.md) for submission details.
