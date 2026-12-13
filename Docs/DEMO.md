# Demo script

About three minutes. It follows the [Buildathon](BUILDATHON.md) timeline. Record build 0.3.0 in a clean Chrome profile installed from the website ZIP with the [reviewer setup](REVIEWER.md). Keep the bookmarks bar, other extensions and personal tabs out of frame. Outside tester sessions were descoped by the owner, so the iteration segment tells the true story of a bug found by an automated test. Do not present it as a tester finding.

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | The website hero, then **Download**, Load unpacked, pin. Keep it fast | “Free, no store, no account. Installed in under a minute.” |
| 0:20 | The fixture workspace. Do the reporting chore by hand with a visible click counter: Open reports, Date range, Queue, Apply filters | “Every morning: same report, same filters, six clicks.” Six is the design count |
| 0:40 | Enable on this site. Repeat the chore. The card appears only after the third return: **You did this 3 times. Save it?** with five steps | “I never pressed record. ClickSaver noticed the third repeat and showed me exactly what it would save.” |
| 1:05 | Save shortcut. Alt+Shift+K, Enter. The status card reaches Shortcut finished on 1 matching report | “Two keys now.” Design count, not a user study |
| 1:25 | Questions: a shortcut learned with different Queue picks shows chips in the popup. Pick Operations, Run | “When something changes between repeats, it asks instead of guessing.” |
| 1:50 | Repair: set the `renamed` mode, Run, it stops. **Fix this step**, click **Run report**, **Continue run** | “Sites change. One click to point at the new button and it keeps going.” |
| 2:15 | Iteration: the keyboard dropdown bug from the automated test, then keyboard repeats producing the same five steps | “Our automated keyboard test caught a real bug: arrowing through a dropdown recorded every option. Now only the final choice counts.” |
| 2:40 | Type in a password field and show it isn't captured. Show **Send report** highlighted and not clicked. Delete | “Passwords and typed text are never stored. Anything that pays, sends or deletes is handed back to you. Everything stays on this device.” |

## Shots to capture in advance

- A shortcut with a Queue question. Seed it by repeating the chore three times with Support, Operations, Support.
- The service worker console showing `chrome.storage.session.get()` after typing synthetic canaries, with no canary values present.
- The website at full width, scrolling once from hero to pricing.

## Claims you can make today

- Automatic detection after exactly three repeats, with none after two. Verified in Chrome on the synthetic fixture.
- Variables: differing dropdown choices become questions; typed text is asked each run and never stored. Verified on the fixture.
- One-click repair of a renamed button, and the run continues once without a duplicate submit. Verified on the fixture.
- Risky clicks (pay, buy, send, delete, publish and similar) are highlighted and never clicked. Verified on the fixture with **Send report**.
- Replay waits for late controls and stops on missing, ambiguous or disabled ones. Cancel and worker interruption never repeat an action.
- Works on any http(s) site the user turns on. Verified live on two public practice sites (Selenium's web form: dropdown question, checkbox, radio, submit across pages; Playwright's TodoMVC: typed-text question on a single-page app). Don't name other sites as tested unless the owner checked them.

Do not claim user-study results, measured time savings from other people, or a tester-driven fix.
