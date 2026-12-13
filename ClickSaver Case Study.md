# ClickSaver Case Study

A Chrome extension for the Silicon Valley Buildathon 2026. Working title. Prepared by Adil Amjad.

## 1. One Line Summary

ClickSaver watches you repeat the same steps on a website, then offers one button to run all of them for you.

## 2. Event Facts

Event: Silicon Valley Buildathon on Devpost, run by the Silicon Hacks Team. Build window: Nov 8 to Dec 15, 2026. Deadline: Dec 15, 11:45 pm EST, which is 9:45 am Dec 16 in Lahore. Judging: Dec 16 to 20. Results: Dec 21. Prize: $500 for 1st place. Places 2 to 10 get recognition. Participants: about 500. Eligibility: students only, companies and professional organizations excluded. Enter as an individual student. Source: https://silicon-valley-buildathon.devpost.com/

## 3. The Problem

People repeat the same web chores every day. They open a dashboard, set a date range, pick a filter and click export. They copy a value from one tab and paste it into a form. Each task takes six to twenty clicks. The steps never change, but the person does them by hand each time.

Current tools split into two groups. Full automation tools need setup, scripts or a paid plan. Simple macro recorders need the user to start and stop a recording and know in advance which task to save. Most people never set up either one.

## 4. The Solution

ClickSaver does the noticing for the user. It records nothing until it sees a pattern. When the same sequence of steps shows up three times on the same site, a small prompt appears: Save this as a shortcut? One click saves the steps. From then on, a Run button replays them.

The core idea is automatic pattern detection. This sets the project apart from record and replay tools.

## 5. Target Users

Freelancers who update client dashboards. Support staff who open the same ticket views. Online sellers who update listings. Students who fill the same forms. Small teams who export weekly reports.

First test group: five to ten people from Discord, WhatsApp and university contacts who do repeated web tasks.

## 6. Core Features for the Hackathon

Mandatory Step capture for clicks, typing and page changes on any site. Pattern detection after three repeats of the same sequence on one domain. One click save and a Run button. Replay engine with waiting for elements to appear. Failure handling. When a step cannot run, the extension highlights the element and asks the user to click it. Local storage only. No server in version one.

Optional Shortcut list with rename and delete. Keyboard shortcut to run a saved task. Export and import of shortcuts as a file.

Skip Accounts, cloud sync, payments, mobile support, AI features.

## 7. How It Works

The extension uses Chrome Manifest V3. A content script on each page listens for click, input and navigation events. Each event becomes a step with an action type, a target description and a timestamp.

Target description uses several signals so replay survives small page changes. These include element id, aria label, visible text, tag name and a CSS path. Replay tries each signal in order.

A background service worker compares recent steps against stored sequences. When a sequence repeats three times on a domain, the worker sends a message to show the save prompt.

Replay runs each step in order. Before each step the engine waits for the target to appear, with a time limit. If the target is missing, replay stops and hands control to the user.

## 8. Tech Stack

TypeScript, Chrome Extension Manifest V3, React for the popup and prompt UI, Vite for the build, chrome.storage.local for data. Optional Next.js landing page for the post hackathon launch. This matches existing skills in TypeScript, React and Node.

## 9. Privacy Rules

The extension never records password fields. It never stores typed values from fields marked sensitive. All data stays on the device. The user sees every saved step and deletes any shortcut at any time. State these rules in the demo and the project description.

## 10. Fit With Judging Criteria

Execution: a working capture, detect and replay loop shown live. Originality: automatic pattern detection in place of manual recording. Value to users: fewer clicks on chores people already do daily. Measure clicks and seconds saved per task. Demo and iteration: the page asks teams to show how testing shaped the build. This is the highest risk and highest reward area for this project. Plan the testing first.

## 11. Testing Plan

Pick three common sites such as Google Sheets, a Shopify or WooCommerce admin and a ticket tool. Run each task by hand and time it. Run the same task with ClickSaver and compare.

Give the extension to three to five real users by day three. Watch where replay breaks. Record the screen. Write down each failure and the fix.

Show in the demo: version one fails on a dropdown, the change made to target matching, and the same task passing after the fix.

## 12. Six Day Plan

Day 1 (Dec 9): Create the extension skeleton. Capture clicks and input. Save steps to storage. Day 2: Build the replay engine with waiting and failure handling. Day 3: Build pattern detection and the save prompt. Hand the first build to testers. Day 4: Fix failures from tester notes. Save before and after recordings. Day 5: Polish the interface. Write the project description, contribution statement and credits for reused tools. Day 6 (Dec 15): Record the demo, upload the files and submit by evening Lahore time.

## 13. Demo Structure (about 3 minutes)

0:00 The chore. Show a real task with a click count. 0:25 The extension notices the repeat and offers a shortcut. 0:55 One click saves it. Run it and show the time saved. 1:30 The first test with a real user and what broke. 2:00 The fix and the second run. 2:30 Privacy rules and next steps.

## 14. Risks and Answers

Websites change layout. Use several target signals and a user handoff when a step fails. Some sites block synthetic events. Test early and list unsupported sites honestly. Capture of many events slows pages. Use light listeners and debounce input events. Six days is short. Cut optional features first and protect the testing story. Originality claim. Many record and replay tools exist. State clearly that automatic detection is the new part.

## 15. Path to a Product

After the hackathon, publish on the Chrome Web Store as a free tool for personal use. Collect usage numbers on saved shortcuts and runs, with user consent.

Paid plan ideas to test: cloud backup and sync across devices, shared shortcuts for small teams, and a library of ready made shortcuts for popular tools. I have no market data on pricing, so test with at least ten users before setting a price.

Launch the paid product under a company name after the event, since the hackathon bars companies from entering.

## 16. Success Measures

For the hackathon: a working demo, three or more real user tests, a clear before and after story, and a submission filed one day early.

For the product: number of installs, shortcuts saved per user, runs per shortcut, and the share of users still active after two weeks.

## 17. Open Questions

Which three sites will anchor the demo. Which testers will be available on days three and four. Final product name and a check of Chrome Web Store naming rules. Whether to disclose any reused code from earlier projects in the submission.
