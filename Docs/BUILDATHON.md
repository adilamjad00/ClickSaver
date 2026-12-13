# Silicon Valley Buildathon 2026

The case study identifies Silicon Hacks Team as organizer and lists November 8–December 15 as the build window, December 16–20 for judging, results December 21, a $500 first prize, recognition for places two to ten, and roughly 500 participants. It describes student-only eligibility and an individual entry by Adil Amjaz. Devpost could not be verified during documentation. Verify event facts, eligibility, submission fields, asset visibility and reuse disclosure directly before relying on them. [Devpost event](https://silicon-valley-buildathon.devpost.com/)

The brief lists December 15 at 11:45 pm EST, equivalent to December 16 at 9:45 am in Lahore if correct. Its working target is December 15 evening Lahore time, with a separate aspirational one-day-early goal. The implementation plan targets December 15 morning Lahore time if the evidence is ready.

| Demo time | Show |
| --- | --- |
| 0:00 | Manual task, click count and elapsed time |
| 0:25 | Third occurrence and the resulting prompt |
| 0:55 | Save, Run, matching task outcome and measured savings |
| 1:30 | A real bug found by the automated keyboard test. Outside tester sessions were descoped by the owner |
| 2:00 | The same workflow after the fix |
| 2:30 | Privacy controls and next steps |

The brief suggests a dropdown regression as an example. Use the issue actually observed. Demonstrate execution, automatic detection, measured user value and iteration as the brief’s judging themes.

## Submission checklist

- [ ] Confirm event cutoff, eligibility, required fields, proof and asset rules.
- [x] Freeze a tested archive with build ID, setup instructions, fixture and precise support limits. Release 0.3.0 and [reviewer instructions](REVIEWER.md) replace 0.2.0 as the submission build.
- [x] Deploy the website from `web/` to Vercel and check the Download button serves the 0.3.0 ZIP with the hash shown on the page. Live at <https://clicksaver-theta.vercel.app>.
- [x] Source pushed to <https://github.com/adilamjad00/ClickSaver> (public, branch `main`).
- [ ] Record the demo with the [demo script](DEMO.md).
- [ ] Upload the demo and test all reviewer links in a clean session.
- [ ] Write an individual contribution statement and inventory libraries, reused code, fonts, icons and third-party assets with their origins and terms. Inventory drafted in [Credits](CREDITS.md). The owner confirms the statement.
- [x] Describe the iteration honestly in the description. Tester sessions were descoped, so the description names the automated-test fix and claims no user-study results.
- [ ] Verify receipt and record its URL and Lahore timestamp in [Progress](../PROGRESS.md).

## Project description draft

**ClickSaver: do it three times, then never again.**

ClickSaver is a free Chrome extension that turns the website chores you keep repeating into one-click shortcuts, without a record button. Turn it on for a site you work in and keep working. When the same run of steps happens three times, a small card asks whether to save it. Run it later from the toolbar or with Alt+Shift+K.

It is built to be trusted with real work:

- **Asks what changes.** If you picked a different option on different repeats, that step becomes a question on each run. Text you type is asked for every time and never stored.
- **Fixes in one click.** If a site renames a button, the run stops and you point at the new one. The shortcut updates and the run continues.
- **Never presses Pay.** Clicks that pay, buy, send, delete or publish are highlighted and handed back to you.
- **Stops when unsure.** Missing, duplicated or disabled controls stop the run and name the step. An action it can't confirm is never repeated.
- **Private by design.** It keeps control names, dropdown choices and page shapes with record IDs removed. Never typed text, passwords, card fields or query strings. No server, account or analytics.

Built with TypeScript, React, Vite and Chrome Manifest V3, with a one-page website on Vercel that serves the extension as a free ZIP. Release 0.3.0 is verified end to end on a local synthetic reporting site by automated Chrome tests, including a clean-profile install of the frozen archive, variables, repair and the risky-click handoff. A live test downloads the ZIP from the website, installs it, and learns and replays tasks on two real public practice sites. On that site, the chore takes six actions by hand and two with the shortcut. An automated keyboard test found that arrowing through a dropdown recorded every option passed, so keyboard users' repeats never matched; ClickSaver now keeps only the final choice.
