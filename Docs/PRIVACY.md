# Privacy and security specification

ClickSaver learns on sites the user enables. Candidate observations and active runs are kept locally for the browser session. Saved shortcuts and settings are durable on the device. The extension has no telemetry, and ClickSaver has no server. Data leaves the computer only through the user's own actions listed under [What can leave the computer](#what-can-leave-the-computer-100). The public version of this policy is the website's [privacy page](../web/privacy/index.html). The website in `web/` has no forms, cookies, analytics or third-party requests; its download is a static file. An action replayed on a site can still cause that site to send its own normal requests.

| Data | Handling |
| --- | --- |
| Passwords, credentials, payment, OTP, private IDs, and marked sensitive fields | Block before reading values or deriving target metadata. An excluded action closes the current learning sequence. |
| Free-form or uncertain text | Skip values from unknown inputs, search, text areas, editors, and fields without an approved nonpersonal value policy. Discard uncategorized paste and clipboard data. |
| Eligible fixed values | Dropdown, radio and checkbox choices and their visible labels, after the label screen below. Allow in bounded candidate buffers and saved steps. Preview before Save and keep values out of application logs. |
| Control names (0.3.0) | A control is described by its role and accessible name (label, ARIA name, text). Names containing an email address or six or more digits are refused, which stops that action from being learned. Element IDs are kept only if they look stable (no runs of digits). |
| Typed text (0.3.0) | Never read during learning: a text step records only which field was used. On a run, the user types the value in the popup; it is validated (1–500 characters), held in worker memory for that run and never written to storage, unless the user turned on “remember” for that field (1.0.0). |
| Routes (0.3.0) | Path segments that look like IDs (numbers, UUIDs, emails, long tokens) become `:id`. Query strings are dropped. Hash routes keep only their path. |
| Site access (0.3.0) | Optional `http://*/*` and `https://*/*` permissions, requested per host only after the user presses Enable on this site. Consent is stored per exact origin. Disabling removes the host permission. |
| URLs and target descriptors | Drop query strings and fragments by default. Permit only safe route templates. Skip token-like and private identifiers and unapproved page text. Avoid complete DOM, HTML, and URL snapshots. |
| Runs and observations | Bound memory, expire candidate records, and clear on site disablement or browser/session reset as applicable. Disabling also stops capture and runs. |
| Saved shortcuts | View, delete, and clear through extension UI. Uninstall removes Chrome's extension-local store. |

## What can leave the computer (1.0.0)

| Path | Started by | Contents |
| --- | --- | --- |
| Chrome sync | Turning it on in Settings. Off by default | Saved shortcuts, without remembered answers, run counts or time saved. Carried by Google under the user's account |
| Check for updates | Pressing the button in Settings | A plain request for the website's `version.json`. No identifiers |
| Pro licence | Pressing Activate or Remove. Not reachable until Pro is on sale | The key, the shop's ID, the fixed label “ClickSaver” and the activation ID, to Polar |
| Backup file, share code | Pressing Download or Copy | Steps, labels and site address. Remembered answers are left out |

## Added in 1.0.0

| Data | Handling |
| --- | --- |
| Remembered answers | Off by default. Dropdown choices per shortcut; typed text only for a field the user ticks. Kept in `answersV1`, apart from the shortcut, and removed with it |
| Keyboard shortcuts | Only a modifier plus one key, or a function key, and only if the page itself handled it. Never a plain letter. Copy, cut and paste are left out |
| Lists | Pasted rows stay in worker memory. Session storage holds outcomes per row, never values. A worker restart ends the list |
| Time saved | Durations and counts per day. No names, sites or steps |
| Frames and web components | Same-origin frames and open shadow roots. Closed shadow roots and frames from another site are not read |
| Cross-site tasks | Learned only if both sites are on. Each step keeps its own origin, and a run stops if either is off |
| Imported shortcuts | Validated like stored records, shown step by step before saving. Importing never turns a site on |
| Administrator policy | `allowedSites`, `disableSharing` and `disableSync` through managed storage |

Gate field classification using element type, autocomplete semantics, normalized safe metadata and a fail-closed allowlist. Check sensitivity again during replay since a site can change. Disable capture on login, billing, and similar sensitive surfaces when identifiable. Exclude background domains, restricted pages, and incognito from v1 support. Keep extension UI and data isolated from page script. Treat page content and incoming messages as untrusted; validate and render as text. Keep code bundled, request origin permission on user action, and reject replay outside the owned run context. Use synthetic data for tests and recordings.

Verify password, OTP, card, private route, marked-sensitive field, and arbitrary text cases by inspecting messages, storage, diagnostic logs, and UI. Verify disablement, revocation, restart, and deletion end-to-end. [Chrome storage reference](https://developer.chrome.com/docs/extensions/reference/api/storage)
