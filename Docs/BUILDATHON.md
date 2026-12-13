# Silicon Valley Buildathon 2026

**Checked on Devpost December 13, 2026.** [Overview](https://silicon-valley-buildathon.devpost.com/) · [Rules](https://silicon-valley-buildathon.devpost.com/rules)

| Item | What Devpost says |
| --- | --- |
| Deadline | December 15 at 11:45 pm EST, shown as **December 16, 2026 at 9:45 am GMT+5 (Lahore)** |
| Schedule | Build and submit November 8–December 15. Judging December 16–20, results December 21 |
| Eligibility | Above the legal age of majority, **students only**, companies excluded, all countries except Brazil, Crimea, Cuba, Iran, North Korea, Quebec and Russia |
| Requirements | An original prototype; a description of the problem or creative goal; a demo or visual walkthrough of the core feature; a short explanation of what was built and tested; accessible project links; credit for reused tools and assets; what each team member contributed |
| Rules | Build during the event, disclose reused components, share only materials you have permission to use |
| Judging | **Execution** (working core feature), **Originality**, **Value to users**, **Demo and iteration** (how testing shaped the build). The overview asks to "see someone use it" and hear "what changed after your first test" |
| Prizes | $500 first place; places 2–10 recognized. 635 participants listed |

The case study's earlier facts (Silicon Hacks Team, about 500 participants) are superseded by the table above where they differ. Eligibility and registration (the **Join hackathon** step) can only be checked from the owner's signed-in Devpost account.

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

- [x] Confirm event cutoff, required fields and asset rules. Checked on Devpost December 13 (table above). Eligibility and registration are the owner's to confirm while signed in.
- [x] Freeze a tested archive with build ID, setup instructions, fixture and precise support limits. Release 0.3.0 and [reviewer instructions](REVIEWER.md) replace 0.2.0 as the submission build.
- [x] Deploy the website from `web/` to Vercel and check the Download button serves the 0.3.0 ZIP with the hash shown on the page. Live at <https://clicksaver123xyz.vercel.app>.
- [x] Source pushed to <https://github.com/adilamjad00/ClickSaver> (public, branch `main`).
- [x] Record the demo with the [demo script](DEMO.md). Done by the owner. A 60-second narrated demo film was also made December 13: `video/ClickSaver-demo.mp4`. Its source is in `video/film`.
- [ ] Upload the demo and test all reviewer links in a clean session.
- [x] Write an individual contribution statement and inventory libraries, reused code, fonts, icons and third-party assets with their origins and terms. Done in [Credits](CREDITS.md): Adil Amjad about 70%, Claude about 30%, as stated by the owner December 13.
- [x] Describe the iteration honestly in the description. Tester sessions were descoped, so the description names the automated-test fix and claims no user-study results.
- [ ] Verify receipt and record its URL and Lahore timestamp in [Progress](../PROGRESS.md).

## Project description draft

Paste into Devpost. Replace `VIDEO_LINK` with the uploaded demo.

**ClickSaver: do it three times, then never again.**

**The problem.** A lot of office work in the browser is the same handful of clicks every day: filter the same report, fill the same form, move the same ticket. Macro tools exist, but you have to know to start a recorder before you begin, and most people don't think of their routine as something worth automating until it's already repetitive.

**What it does.** ClickSaver is a free Chrome extension that notices the repetition for you. Turn it on for a site you work in and keep working. When the same run of steps happens three times, a small card says "You did this 3 times. Save it?" Save it, and next time it's one click from the toolbar or Alt+Shift+K.

- **Asks what changes.** If you picked a different option on different repeats, that step becomes a question on each run. Text you type is asked for each time and never stored.
- **Fixes in one click.** If a site renames a button, the run stops; you point at the new one and it continues.
- **Never presses Pay.** Clicks that pay, buy, send, delete or publish are highlighted and handed back to you.
- **Stops when unsure.** Missing, duplicated or disabled controls stop the run and name the step. An action it can't confirm is never repeated.
- **Private by design.** It keeps control names, dropdown choices and page shapes with record IDs removed — never typed text, passwords, card fields or query strings. No server, account or analytics.

**How I built it.** TypeScript, React (popup), plain DOM in a closed shadow root (in-page card), Vite and Chrome Manifest V3. Detection is a pure function over a bounded, sanitized session trace; replay sends each step over its own port bound to one document, so a closed tab or restarted worker can never cause a late or duplicate click. The website is a static Vite page on Vercel that serves the extension as a free ZIP with its SHA-256.

**What I tested and what changed.**
- 40 automated tests, most of them driving the real unpacked extension in Chrome: three-repeat detection, Save, Run, restart, Delete, privacy canaries, delayed/missing/duplicate/disabled controls, cancel and worker crashes, variables, repair and the risky-click handoff. A separate test installs the frozen ZIP in a clean profile.
- A live test downloads the ZIP from the website, installs it, and learns and replays tasks on two real public practice sites (a Selenium web form and the Playwright TodoMVC app).
- **Testing changed the build three times:** (1) a keyboard test showed that arrowing through a dropdown recorded every option passed, so keyboard users' repeats never matched — now only the final choice counts; (2) a browser test caught that learned steps carried internal bookkeeping, so Save silently failed — steps are now rebuilt field by field, with a regression test; (3) the first live run on a real form produced names like "any Dropdown (select)" — names now read "· asks for Dropdown".
- I tested it myself in Chrome on the bundled demo site and on real sites.

**Try it.** Website and download: https://clicksaver123xyz.vercel.app · Code: https://github.com/adilamjad00/ClickSaver · Reviewer steps: `Docs/REVIEWER.md` in the repo · Demo: VIDEO_LINK

**Who built what.** Individual entry by Adil Amjad. I came up with ClickSaver, designed how it works (three-repeat detection, the privacy rules, questions on each run, stop-when-unsure replay, the risky-click handoff), directed every build phase, tested it and decided what shipped. Claude (Anthropic), through Claude Code, was my coding assistant: it wrote much of the TypeScript and tests at my direction, drafted docs and the website, and helped make the demo video. My estimate: about 70% me, 30% Claude.

**Credits.** Built with React, Vite, TypeScript and Puppeteer (tests). Website and video fonts Bricolage Grotesque and Geist (SIL OFL). Demo video made with HyperFrames, with a synthetic narrator voice (Kokoro). Music: Sascha Ende, ende.app (CC BY 4.0); sound effects from Pixabay and Kenney (CC0). Every product shot in the video is the real extension. Full list in `Docs/CREDITS.md`.
