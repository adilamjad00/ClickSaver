# Replay and recovery

Start only after the user presses Run. Check enabled origin, expected starting route, site permission, and availability of a top-level document. Allow one active run per tab. Sequence states are ready → running → completed, stopped, canceled, or interrupted. A stopped state ends automation. The user retains browser control.

## Resolve a target

Try stable IDs first, then accessible names, then normalized visible text. Use tag/role as a compatibility filter and structural CSS as a guarded fallback. Generate selectors as data with escaping, never execute selector-like page content as script. Resolve a unique visible, connected and compatible element. If signals conflict, require corroboration or stop. Reject ambiguous matches, disabled/inert targets, and an element whose context changed between resolution and dispatch.

Wait for availability using a bounded observer and limited rechecks. Start with a five-second per-step test default and cancelable waits. Validate route and permission again just before dispatch. Execute supported click and approved input actions once. Use observable route or UI changes when the workflow provides a postcondition. Treat navigation checkpoints as waits for an observed destination, including across a full reload on the same enabled origin. Claim workflow success only to the extent verified.

| Failure | Expected treatment |
| --- | --- |
| Target missing or timeout | Stop, show step and target description, and hand control back |
| Target ambiguous | Stop without clicking or highlighting an arbitrary candidate |
| Unique target requires a trusted user action | Stop, highlight if safe, and ask the user to perform the action |
| Wrong origin, document replaced unexpectedly, permission lost | Stop and suppress subsequent dispatch |
| Unknown result, stale acknowledgment, worker interrupted after dispatch | Stop, report uncertainty, and preserve the completed-step summary |
| User cancels | Stop future actions and clean up UI/observers. Show any action already dispatched. |

Require a manual handoff for sensitive or clearly consequential actions such as authentication, checkout, deletion, publishing, account/security changes, and real submissions. Favor filtering, viewing, and controlled exports in demos. A repeated replay or click-spam on Run cannot create a new suggestion or duplicate a dispatched action.
