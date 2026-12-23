# Level 3: advanced

## Status in 1.0.0

| # | Status | Notes |
| --- | --- | --- |
| 3.1 | Built | Both sites must be on |
| 3.2 | Built in a smaller form | “If it is not there: skip or finish early”. No conditions on page content |
| 3.3 | Built | Once for every matching control, or again while it is there |
| 3.4 | Built | Same-origin frames and web components. Frames from another site are not supported |
| 3.5 | Built | Proposed, used only after the user agrees |
| 3.6 | Built | Named key combinations the page answers to |
| 3.7 | Built without accounts | Share codes and files |
| 3.8 | Built without a server | Chrome sync, within its size limits |
| 3.9 | Not built | Needs a quality test set and a model many computers lack |
| 3.10 | Not built | A different product |
| 3.11 | Built | Allowed sites, sharing off, sync off. Tested in units, not with a real admin console |

The original plan follows.

Larger engine work. Each item needs a design note in Docs/DECISIONS.md before code.

| # | Item | Idea | Hard parts |
| --- | --- | --- | --- |
| 3.1 | **Cross-site tasks** | A task that starts in the CRM and finishes in the helpdesk | Consent per origin; today an origin change discards the block on purpose |
| 3.2 | **Branching** | "If the table is empty, stop; otherwise export" | Needs readable page conditions without reading page content broadly |
| 3.3 | **Loops inside a shortcut** | Repeat steps for every row in a table | Row identity without storing row content; stop rules |
| 3.4 | **Frames and shadow DOM** | Support controls inside iframes and web components | Per-frame consent and targeting |
| 3.5 | **Smarter matching** | Recover a renamed button automatically when only one candidate fits, and ask the user to confirm | Must still stop when unsure; confirmation UI |
| 3.6 | **Keyboard-only tasks** | Learn tasks done with shortcuts, not clicks | Key events can carry typed text; allow only named shortcuts |
| 3.7 | **Team sharing** | Share a shortcut with a teammate as a link or file | Accounts, storage, abuse; a shortcut contains page labels, which may be sensitive inside a company |
| 3.8 | **Cloud backup and sync** | Shortcuts follow you across computers | `chrome.storage.sync` limits are small; anything beyond needs a server and an account |
| 3.9 | **On-device AI naming** | Better names and step descriptions | Built-in browser models only; no page data to a cloud model |
| 3.10 | **Desktop companion** | Same idea for desktop apps | Different product; accessibility APIs per OS |
| 3.11 | **Enterprise policy install** | Admins push ClickSaver with allowed sites pre-set | Managed storage schema; support burden |
