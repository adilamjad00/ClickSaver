# Product requirements

> **1.0.0 goes beyond this MVP scope.** Rename, import and export, tasks across two sites, same-origin frames, lists, repeats,
> reminders and Chrome sync are built. The acceptance criteria CS-01 to CS-06 still hold and are tested. Accounts, a ClickSaver
> server, mobile and AI stay out. See [Decisions](DECISIONS.md#release-100--december-23) and the [backlog status](../Later/README.md).

ClickSaver helps people who regularly perform the same multi-step task in Chrome. A reporting freelancer might open a dashboard, pick a fixed date range, set a filter, and export a report. The automatic suggestion is the product differentiator. The user starts learning by enabling a site and doing the chore normally. The case study estimates six to twenty clicks per manual chore. Treat that range as a hypothesis until measured.

## Users and candidate tasks

| Audience | Candidate workflow |
| --- | --- |
| Freelancers and small teams | Filter a client dashboard and export a report |
| Support staff | Open a queue and apply view filters |
| Online sellers | Open an admin view and filter sandbox listings |
| Students | Navigate to a recurring form and fill approved demo inputs |

The brief also describes cross-tab copy and paste as a pain point. Keep the first release to single-tab, same-site workflows. Recruit through university contacts, Discord, and WhatsApp with a pool of five to ten candidates and a target of three to five observed early sessions.

## MVP acceptance criteria

| ID | Requirement and acceptance |
| --- | --- |
| CS-01 | On an enabled, eligible desktop Chrome site, observe user clicks, eligible edits, and supported page changes. Listening becomes inactive after disablement. |
| CS-02 | Two completed matching occurrences produce zero suggestions. A third independent same-site occurrence produces one suggestion. A different site, canceled sequence, or replay cannot supply the third occurrence. |
| CS-03 | Save creates one durable shortcut with one action. The popup exposes Run, ordered step details, and Delete. Dismiss leaves no saved shortcut. An optional rename may follow core delivery. |
| CS-04 | Run requires an explicit user action and the expected start context. It executes steps in order, waits for delayed targets within a bound, and completes only when the supported action sequence reaches its expected end. |
| CS-05 | Missing, ambiguous, or unsupported actions stop automatic execution and show the pending step. Highlight a uniquely resolved target when the user can safely finish it manually. |
| CS-06 | Password and sensitive data stay out of capture and storage. Candidate observations use bounded local session storage, and saved shortcuts stay on the device. Deletion works after restart and the cleared shortcut disappears from the popup. |
| CS-07 | Demonstrate capture → detect → save → run, timed manual versus assisted runs, and a documented tester-driven fix. Report measured evidence and coverage. |

## Release scope

Chrome desktop, Manifest V3, TypeScript, React, Vite, and local extension storage form the MVP. Use a general browser implementation and certify specific workflows with tests. Browser-restricted pages, cross-origin frames, clipboard transfer, cross-tab workflows, and unverified widget classes fall outside first coverage. Optional rename, keyboard invocation, and file import/export have lower priority. Accounts, server, cloud sync, payments, mobile and AI are outside v1. A post-event Next.js landing page is optional.
