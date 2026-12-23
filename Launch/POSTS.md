# Launch posts

Edit these into your own voice before posting. Do not add user numbers or quotes until you have real ones.

## Product Hunt

**Name** · ClickSaver

**Tagline** (60 characters at most)

> Do it three times. Then never again.

**Description** (500 characters at most)

> ClickSaver is a Chrome extension that notices when you repeat the same clicks on a website. On the third time it offers to save them as a one-click shortcut. No recorder, no flowchart. It asks for the parts that change, stops when something looks wrong, and leaves Pay, Send and Delete to you. Everything stays on your computer.

**First comment**

> Hi, I'm Adil. I made ClickSaver because automation tools ask you to stop working and build something first. Most small chores never earn that.
>
> So this one watches for repeats instead. Turn it on for a site, work as usual, and the third time you do the same thing it offers to take over.
>
> Two rules shaped it. It never presses a button that pays, sends, deletes or publishes. And it doesn't read what you type while it learns.
>
> The core is free and stays free. Pro is open to everyone right now and will later cost $9 once.
>
> There is a practice site if you want to try it without touching real work. I'd love to know which chore you tried first, and where it got stuck.

## Show HN

**Title** · Show HN: ClickSaver – notices repeated clicks in Chrome and offers to replay them

> ClickSaver is a Chrome extension (Manifest V3, TypeScript). You enable it per site and work normally. After three matching repeats it offers to save the steps.
>
> How it works: each action is stored as role plus accessible name, not a CSS path. IDs in URLs become :id. Repeats are matched on a masked shape, so if you pick a different dropdown value each time it still counts, and that step becomes a question.
>
> Replay is deliberately timid. Every step must match exactly one visible, enabled control or the run stops. If the worker dies in the middle of a click it reports "may have already happened" and does not retry. Buttons named like pay, send, delete or publish are never clicked.
>
> Privacy: text fields are recorded as "used", without the value. No server and no analytics.
>
> Limits: no canvas apps (Sheets, Figma), one tab at a time, English words for spotting risky buttons, and desktop Chrome or Edge.
>
> You can try it on a practice site with made-up data: https://clicksaver123xyz.vercel.app/practice/
>
> I'd like feedback on the matching rules and on where replay stops when it shouldn't.

## Reddit (r/chrome_extensions, r/productivity; read each group's self-promotion rules first)

> **I made an extension that notices when you repeat the same clicks and offers to do them for you**
>
> [Open with a chore of your own, in one sentence.] Recording a macro often takes longer than the chore. So I made a Chrome extension that notices by itself: do something three times and it asks whether to save it.
>
> It stops if it isn't sure, and it never presses Pay, Send or Delete. Free, no account, and your shortcuts stay on your computer.
>
> What chore would you try it on?

## Short posts

> You did this 3 times. Save it?
> ClickSaver is a Chrome extension that turns repeated clicks into one. No recorder. https://clicksaver123xyz.vercel.app

> Most automation tools ask you to build something. ClickSaver waits until you've done it three times, then offers.

## Launch day

1. Store listing live, website button pointing to it, version check working.
2. Post on Product Hunt first, Show HN on a different day. Answer every comment that day.
3. Watch GitHub issues. The most useful report is a site where the card never appears or a run stops.
