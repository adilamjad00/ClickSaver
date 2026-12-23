# Store listing

Upload `release/clicksaver-1.0.0.zip`. Chrome's developer account has a one-time fee; check the current amount when you
register. The same ZIP can go to Edge Add-ons.

## Listing

**Name** · ClickSaver

**Summary** (132 characters at most)

> Notices the clicks you repeat on any website and turns them into a one-click shortcut. Private, on-device.

**Category** · Productivity, Workflow and Planning

**Language** · English

**Description**

> Do a task three times. ClickSaver offers to do it from then on.
>
> There is no record button and nothing to build. Turn ClickSaver on for a site and work as usual. When you repeat the same steps a third time, a small card asks "Save it?" From then on the whole task is one click.
>
> GOOD FOR
> • Opening the same report with the same filters every morning
> • Looking up customers, orders or tickets
> • Tagging, sorting and closing records in an admin panel
> • Working through a list, one line at a time
>
> IT ADAPTS
> • Picked a different team each time? The shortcut asks which one
> • Typed a search? It asks for the text on each run
> • A button got a new name? ClickSaver points at the likely one and waits for your yes
>
> YOU STAY IN CHARGE
> • Buttons that pay, send, delete or publish are highlighted for you to press. ClickSaver never presses them
> • If something is missing or unclear, the run stops and tells you which step
> • Reminders and offers never run anything by themselves
>
> PRIVATE BY DESIGN
> • Works only on sites you turn on, one at a time
> • What you type is not read while it learns
> • No account, no analytics, no ClickSaver server
>
> FREE
> Learning, saving, running and fixing shortcuts, renaming, reordering, time saved and backups.
>
> PRO, open to everyone during early access
> Run from any tab, run over a pasted list, repeat steps for every row, reminders, folders and tags, sharing, and Chrome sync. Later, Pro will cost $9 once. No subscription.
>
> Not for apps that draw everything on a canvas, such as online spreadsheets and design tools.

**Images** · `images/store-1-suggestion.png` to `store-5-shortcuts.png`, `store-tile-small.png`, `store-tile-marquee.png`.
Icon: `public/icons/icon-128.png`.

**Links** · Website `https://clicksaver123xyz.vercel.app` · Support `https://clicksaver123xyz.vercel.app/support/` ·
Privacy policy `https://clicksaver123xyz.vercel.app/privacy/`. Replace these if you buy a domain first.

## Privacy tab

**Single purpose**

> ClickSaver notices tasks a user repeats on websites they turn it on for, and replays a saved task when the user asks.

**Permission reasons**

| Permission | Reason to paste |
| --- | --- |
| `storage` | Keeps the user's shortcuts, settings and the list of sites they turned on, on their computer. |
| `scripting` | Adds the script that notices repeated steps and replays a shortcut, only on sites the user turned on. |
| `activeTab` | Reads the address of the tab where the user opened the popup, to offer turning ClickSaver on for that site. |
| `alarms` | Times the reminders a user sets for a shortcut. |
| `notifications` (optional) | Shows those reminders. Asked for when the user sets the first one. |
| Host access (optional) | A repeated task can be on any website, so the possible hosts are all http and https sites. None is granted at install. Chrome asks for one site at a time, after the user presses "Enable on this site". |

**Remote code** · No. All code is in the package.

**Data usage** · Tick these, because the extension handles them, even though they stay on the computer:

- *User activity*: names of the controls the user clicked, on sites they turned on.
- *Web history*: the site address and page shape where a shortcut starts, with record IDs and query strings removed.
- *Website content*: labels of buttons, fields and dropdown choices used in a shortcut.

Leave the rest unticked. Tick all three certifications: data is not sold, not used for unrelated purposes, and not used for
creditworthiness. They match the privacy policy.

## Notes for the reviewer

> No account is needed.
> 1. Open https://clicksaver123xyz.vercel.app/practice/ and choose the weekly report task.
> 2. Click the ClickSaver icon, press "Enable on this site" and allow the prompt.
> 3. Do the task as described on the page three times. A card appears: "You did this 3 times. Save it?"
> 4. Press "Save shortcut", open the popup and press "Run".
> The broad optional host access is needed because users choose which sites to use. Nothing runs on a site before step 2.
