# Privacy and security specification

ClickSaver learns on sites the user enables. Candidate observations and active runs are kept locally for the browser session. Saved shortcuts and settings are durable on the device. v1 has zero extension telemetry and sends zero shortcut data to a remote service. The extension makes no network requests of its own. The website in `web/` has no forms, cookies, analytics or third-party requests; its download is a static file. An action replayed on a site can still cause that site to send its own normal requests.

| Data | Handling |
| --- | --- |
| Passwords, credentials, payment, OTP, private IDs, and marked sensitive fields | Block before reading values or deriving target metadata. An excluded action closes the current learning sequence. |
| Free-form or uncertain text | Skip values from unknown inputs, search, text areas, editors, and fields without an approved nonpersonal value policy. Discard uncategorized paste and clipboard data. |
| Eligible fixed values | Dropdown, radio and checkbox choices and their visible labels, after the label screen below. Allow in bounded candidate buffers and saved steps. Preview before Save and keep values out of application logs. |
| Control names (0.3.0) | A control is described by its role and accessible name (label, ARIA name, text). Names containing an email address or six or more digits are refused, which stops that action from being learned. Element IDs are kept only if they look stable (no runs of digits). |
| Typed text (0.3.0) | Never read during learning: a text step records only which field was used. On a run, the user types the value in the popup; it is validated (1–500 characters), held in worker memory for that run and never written to storage. |
| Routes (0.3.0) | Path segments that look like IDs (numbers, UUIDs, emails, long tokens) become `:id`. Query strings are dropped. Hash routes keep only their path. |
| Site access (0.3.0) | Optional `http://*/*` and `https://*/*` permissions, requested per host only after the user presses Enable on this site. Consent is stored per exact origin. Disabling removes the host permission. |
| URLs and target descriptors | Drop query strings and fragments by default. Permit only safe route templates. Skip token-like and private identifiers and unapproved page text. Avoid complete DOM, HTML, and URL snapshots. |
| Runs and observations | Bound memory, expire candidate records, and clear on site disablement or browser/session reset as applicable. Disabling also stops capture and runs. |
| Saved shortcuts | View, delete, and clear through extension UI. Uninstall removes Chrome's extension-local store. |

Gate field classification using element type, autocomplete semantics, normalized safe metadata and a fail-closed allowlist. Check sensitivity again during replay since a site can change. Disable capture on login, billing, and similar sensitive surfaces when identifiable. Exclude background domains, restricted pages, and incognito from v1 support. Keep extension UI and data isolated from page script. Treat page content and incoming messages as untrusted; validate and render as text. Keep code bundled, request origin permission on user action, and reject replay outside the owned run context. Use synthetic data for tests and recordings.

Verify password, OTP, card, private route, marked-sensitive field, and arbitrary text cases by inspecting messages, storage, diagnostic logs, and UI. Verify disablement, revocation, restart, and deletion end-to-end. [Chrome storage reference](https://developer.chrome.com/docs/extensions/reference/api/storage)
