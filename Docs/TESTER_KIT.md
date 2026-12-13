# Tester kit

Phase 5 facilitator guide. The owner descoped outside sessions for the Buildathon entry on December 13, so this kit is for testing after the event. One session takes about 20 minutes and gives one participant's matched manual and assisted benchmark plus observed issues. Run at least three sessions, fix one observed issue, then rerun the same task on the fixed build. Requirements come from [Testing](TESTING.md).

| File | Who uses it |
| --- | --- |
| [Recruitment message](tester-kit/RECRUIT.md) | You, to invite five to ten contacts |
| [Consent note](tester-kit/CONSENT.md) | Participant, before anything starts |
| [Task sheet](tester-kit/TASK_SHEET.md) | Participant, during the session |
| [Observation log](tester-kit/OBSERVATION_LOG.md) | You, one copy per session |
| [Trial log template](tester-kit/trials-template.csv) | You, one row per timed attempt |

## Where data goes

- **In the project:** `research/trials.csv` and `research/sessions/P01.md`, `P02.md` and so on. Use participant IDs only. No names, handles, faces, voices or screenshots of personal tabs.
- **Outside the project:** the list that maps names to IDs, signed or messaged consent, and raw recordings. Keep them in a private folder such as `Documents\ClickSaver-research-private`. Share only consented, redacted clips.

## Before each session

1. Start the fixture with `npm run fixture` and leave it running. Check `http://127.0.0.1:4174/` opens.
2. Build the version under test with `npm run build`. Write down the build ID. Use the ID in `release/RELEASE.json`.
3. Open a never-used Chrome profile for this participant. Replace `P01` with their ID:

   ```powershell
   & "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" "--user-data-dir=$PWD\.chrome-profiles\P01" --no-first-run chrome://extensions
   ```

4. Turn on **Developer mode**, choose **Load unpacked**, select `dist/`, and pin ClickSaver from the puzzle-piece menu. Do not enable the site. The participant does that.
5. Open `http://127.0.0.1:4174/` in that window. Close every other tab. Note the Chrome version from `chrome://version`.
6. Have a stopwatch ready, such as a phone, plus this guide, a blank observation log and the trial log open.
7. If the participant agreed to recording, start it now. On Windows, Xbox Game Bar records the Chrome window with **Win+Alt+R**.

For a remote participant, send them the release ZIPs and [Reviewer instructions](REVIEWER.md) setup section, ask them to share their screen, and count from the shared screen.

## Session script

Say things in quotes roughly as written. Do not explain how ClickSaver works before the session ends.

### 1. Welcome and consent · 2 min

“Thanks for helping. I'm testing a Chrome extension, not you. There are no wrong moves. Please think out loud as you go. I'll mostly stay quiet so I can see what's confusing.”

Read or send the [consent note](tester-kit/CONSENT.md). Get a clear yes for the session and a **separate** yes or no for recording. If recording is a no, stop any recording and take notes only.

### 2. Setup · timed, mode `setup`

“The ClickSaver icon is in the toolbar. Please turn it on for this site.”

Start the clock at their first click. Stop it when the popup shows the site as enabled. Log one `setup` row. Note any hesitation at the Chrome permission prompt.

### 3. Manual chore · three timed trials, mode `manual`

Hand over the [task sheet](tester-kit/TASK_SHEET.md), part A. “Please do this report three times, the way you normally would. Each time, go back to the workspace when you're done.”

For each trial, start the clock at the first task action, **Open reports**. Stop it when **1 matching report** is on screen. Count actions with the rules below. Log one `manual` row per trial. **Return to workspace** is a reset and is not counted or timed.

After the third return, the **You did this 3 times. Save it?** card should appear. Say nothing. Watch for 20 seconds and note what they say and do. If they ask, say “What do you think it's asking?” If they have not chosen within 60 seconds, say “Please do whatever you think is right.”

### 4. Save · timed, mode `save`

Time from the card appearing to the moment they choose **Save shortcut** or dismiss it. Log one `save` row. If they dismiss it, note why in their words, then say “Please do the report by hand three more times” and repeat step 3 once to get the card back. If they dismiss it again, record that as a finding and skip to step 6.

### 5. Assisted chore · three timed trials, mode `assisted`

Part B of the task sheet. “Now get the same report again, using whatever is fastest.”

- **Trial 1 is unprompted.** Give no hint. If they have not found the popup **Run** button after 2 minutes, say “Try the ClickSaver icon,” and write `hinted` in the notes.
- **Trials 2 and 3.** “Same again, please.”

Start the clock at their first action from the workspace. That is usually the toolbar icon. Stop it when the page shows **Shortcut finished** and **1 matching report**. Log one `assisted` row per trial. A trial started on the Reports page counts **Go to start page** as an action.

### 6. Debrief · 5 min

Ask these questions and write their answers in the observation log. Paraphrase rather than quote anything that identifies them.

1. In your own words, what did the card after the third report mean?
2. Before you saved it, did you know what it would do? What told you?
3. What was confusing, slow or surprising?
4. From 1 (very hard) to 5 (very easy), how easy was the second way? Why?
5. Would you trust this on a real work website? What would have to be true?
6. Which repeated chore in your own week would you use it for? Describe the task only, not the company.

Thank them. Stop the recording. Close the Chrome window.

## Counting rules

- **Action.** One mouse press on anything: page, toolbar, popup, Chrome prompt or the in-page card. A dropdown chosen by mouse is two actions, open and choose. A key press that activates or changes a control is one action: Enter, Space or an arrow that changes a dropdown. Tab and focus moves are not counted. Note keyboard use.
- **Clock.** Starts at the first action of the task and stops at verified completion. Pauses are not removed. If you intervene, keep the clock running and note it.
- **Design baseline.** The manual chore takes at least six actions: Open reports, two dropdowns at two each, Apply. Assisted takes at least two: the toolbar icon and **Run**. Larger measured counts are findings, not errors.
- **Failure.** The wrong result, giving up, or being stuck for 60 seconds without progress. After 60 seconds of no progress, give the smallest hint that helps, log `completed` as `no` with the reason, and finish the attempt as a separate untimed step if needed.

## Trial log

Copy [the template](tester-kit/trials-template.csv) to `research/trials.csv` once, then add a row per attempt. Columns:

| Column | Value |
| --- | --- |
| `date` | Lahore date, `2026-12-14` |
| `build_id` | The ID in `release/RELEASE.json`, for example `0.3.0+…` |
| `chrome_version` | From `chrome://version`, such as `158.0.8127.108` |
| `participant_id` | `P01`, `P02` and so on |
| `task` | `reports-support-7d` for the fixture chore |
| `mode` | `setup`, `manual`, `save` or `assisted` |
| `trial` | 1, 2, 3 within that mode |
| `clicks` | Counted actions |
| `seconds` | Elapsed seconds, one decimal is enough |
| `completed` | `yes` or `no` |
| `expected` | Such as `1 matching report` |
| `actual` | What the page showed |
| `failure_reason` | Empty when completed |
| `notes` | `hinted`, keyboard use, anything odd. Quote the field if it has commas |

Print the benchmark tables for [Progress](../PROGRESS.md) with:

```powershell
node scripts/benchmark-summary.mjs research/trials.csv
```

It reports attempted and completed trials, each participant's median manual and assisted clicks and seconds, and their differences, grouped by build.

## After three sessions: the fix loop

1. Read the observation logs together and pick the issue that hurt the most participants or caused a failure. It must be something you observed, not a guess.
2. Write it up in one line per participant in `research/sessions`: what they did, what they expected, what happened.
3. Ask Claude Code to fix it with a regression test. Bump the version, such as 0.2.1, and run `npm run release` to refreeze.
4. Rerun the **same task** on the new build. Use a new participant if you can, or the same participant in a fresh profile. Log rows with the new `build_id`.
5. Record the before and after rows, the fix and the build IDs in Phase 5 of [Progress](../PROGRESS.md).
