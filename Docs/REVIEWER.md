# Reviewer instructions

ClickSaver 1.0.0 is a Chrome extension that notices a repeated website chore and offers to save it as a one-click shortcut. You can try it on a bundled synthetic reporting site in about five minutes, then on any site you use.

## You need

- Desktop Google Chrome. The release was verified on Chrome 158.
- `clicksaver-1.0.0.zip`, from the website's **Download** button or the release folder. `RELEASE.json` lists its SHA-256 hash, which the website also shows.
- For the synthetic site only: `clicksaver-fixture-1.0.0.zip` and Node.js 22.12 or later. No `npm install` is needed.

## Install

1. Extract `clicksaver-1.0.0.zip` to a folder you will keep.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Choose **Load unpacked** and select the extracted folder. A separate Chrome profile keeps the test isolated.
4. Pin ClickSaver from the toolbar puzzle-piece menu.

## Try the loop on the synthetic site

1. Extract the fixture archive and run `node serve-fixture.mjs` in it. It prints `ClickSaver fixture ready at http://127.0.0.1:4174/`. Pass another port as the first argument if 4174 is taken.
2. Open `http://127.0.0.1:4174/`. Open the ClickSaver popup, choose **Enable on this site**, and allow the Chrome prompt.
3. Do the chore by hand. Choose **Open reports**, set **Date range** to **Last 7 days** and **Queue** to **Support**, choose **Apply filters** and check for **1 matching report**. Then choose **Return to workspace**.
4. Repeat step 3 twice. Nothing appears after the second repeat. After the third return to the workspace, a card says **You did this 3 times. Save it?** and lists five steps.
5. Choose **Save shortcut**.
6. On the workspace, press **Alt+Shift+K** (or click the toolbar icon) and choose **Run** on “Reports: Last 7 days, Support”. A status card shows progress and then **Shortcut finished**.
7. In the popup, choose **Delete**. **Undo** brings it back.

## Things worth trying

- **Questions.** Repeat the chore three times but pick **Operations** instead of Support on one repeat. The saved shortcut asks for the Queue as chips in the popup before each run. A step that types into a search box always asks for the text; the text is held in memory for that run only.
- **More.** Open the dashboard from the popup for the editor, repeats, run over a list, reminders, backup and time saved. The website's `/practice/` pages have a task for each.
- **Repair.** On the workspace, open DevTools and run `sessionStorage.setItem('clicksaver-fixture-mode', 'renamed')`. The Apply button is now **Run report**. Run the shortcut: it stops at the missing step. Choose **Fix this step**, click **Run report**, then **Continue run**. The shortcut now uses the new button. Run `sessionStorage.removeItem('clicksaver-fixture-mode')` to reset.
- **Risky steps.** Reports has a **Send report** button. If a learned task includes it, the run highlights it and stops so you click it yourself.
- **Safe stop.** Set the mode to `'delayed:4000'` and press **Cancel** on the page card while it waits; the button appears later and is not clicked. `'missing'`, `'duplicate'` or `'disabled'` show a stopped run that names its pending step.
- **Privacy.** Under **Synthetic privacy test fields** on Reports, type into the password, one-time code, card, notes or private field. ClickSaver never records the values and the sequence restarts. To inspect, open `chrome://extensions` → ClickSaver → **service worker** and run `await chrome.storage.session.get()` and `await chrome.storage.local.get()`.
- **A real site.** Open a site you use with a test or sandbox account, enable ClickSaver there, and repeat a short task three times. Pages whose address contains a record ID can't be opened automatically, so start runs from that page yourself.
- **Control.** **Disable on this site** stops learning, removes the site permission and clears temporary history. **Not now** or Escape on a suggestion saves nothing.

## Limits of this build

- A task stays in one tab. It may cross two sites if both are turned on. Frames from another site, and apps drawn on a canvas, are not supported.
- Automated tests cover the local synthetic site. A live test covers two public practice sites (Selenium's web form and Playwright's TodoMVC demo). Sites behind a login, and complex apps, haven't been tested.
- A suggestion appears when you return to the starting page, or after an 8-second pause at the end of a task.
- Six actions down to two clicks is the design count on the fixture, not a measured result. See [Progress](../PROGRESS.md) for verified results.

Learning data and shortcuts stay in Chrome extension storage on your device. The extension sends no telemetry. It contacts the network only when you press **Check for updates** or turn on Chrome sync.
