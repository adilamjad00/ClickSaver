# User experience

**Current screens (1.0.0).** *Popup:* shortcuts for this page, search over all shortcuts, keys 1–9, questions, skip and rename,
pause for an hour. *Card on the page:* suggestion, offer, progress, fix. *Dashboard:* Shortcuts with folders, tags and an
editor, Time saved, Run over a list, Backup and share, Settings, Pro, Welcome. Light and dark follow the system or a setting.
Delete happens at once with Undo. The text below is the original specification.

## Enable and learn

The popup shows the current site and an Enable on this site action. Explain that ClickSaver observes eligible actions while the site is enabled, keeps a short on-device history to detect repeats, and saves a replayable shortcut only on request. Display site permission denial, unsupported pages, and learning state plainly. Disabling a site clears its pending observations and blocks runs until re-enabled. Saved shortcuts remain accessible for review and deletion.

## Suggest and save

Show “You did this 3 times. Save it?” in a dismissible in-page prompt after the third qualifying occurrence. Show the site, generated shortcut name, step count, and expandable ordered preview. Save is one explicit action. Dismiss keeps attention on the site and suppresses repeat prompts for that candidate during the browser session. Display saved confirmation only after storage acknowledges it. Show a retryable error if the write fails.

## Run and recover

The popup lists saved shortcuts applicable to the current site and presents Run, details, and Delete. Show a clear action when the user is on the wrong starting page. During replay, show progress and Cancel in a page-level status control that survives popup closure. Show completed and stopped outcomes separately. On a stopped action, show the step, page context, and any confirmed completed actions. When a safe visible target can be identified, highlight it and ask the user to perform the action. When the target is absent or ambiguous, describe it and hand over control. A stopped run ends automation. A new Run starts at step one and requires user review of existing page state.

## Accessibility and copy

Support keyboard traversal, visible focus, an accessible name for each control, Escape for dismissal, and a polite live region for status. Preserve the page's focus when presenting a suggestion and restore focus when dismissal follows keyboard interaction. Label highlights with text and use styling that remains legible in light and dark pages. Mask available input metadata in previews and escape all site-derived labels. Use “may have already happened” for an uncertain action outcome.
