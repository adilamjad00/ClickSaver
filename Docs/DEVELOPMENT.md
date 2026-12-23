# Development and packaging

## Install and build

Use Node 22.12 or later in the 22.x line, or Node 24 or later, with npm and desktop Google Chrome.

```sh
npm ci
npm run build
npm test
```

`npm test` type-checks, builds, starts the reporting fixture on loopback, and exercises the unpacked extension in a fresh temporary Chrome profile. It uses installed Chrome. To use a different compatible Chrome binary, set `CLICKSAVER_CHROME` to its executable path. The browser checks open the action popup, exercise reporting capture, privacy filtering and disablement, then replay recovery and the full detect, save, run and delete loop. The browser files run three at a time, and a full run takes about four minutes. `npm run test:unit` alone takes seconds.

## Manual verification in an isolated profile

1. Run `npm run fixture` and leave the server running. The fixture uses `http://127.0.0.1:4174/`.
2. Launch Chrome with a separate user data directory. On Windows, from PowerShell at the workspace root:

   ```powershell
   & "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" "--user-data-dir=$PWD\.chrome-profile" --no-first-run chrome://extensions
   ```

3. Enable Developer mode, choose Load unpacked, and select `dist/`. Open ClickSaver from the Chrome toolbar and check for **Extension ready · v1.0.0**.
4. Open the [local fixture](http://127.0.0.1:4174/), reopen the popup, and choose **Enable on this site**. Grant the Chrome permission when prompted. Select **Open reports**, choose **Last 7 days** and **Support**, and click **Apply filters**. The result is **1 matching report**, Inbox volume. Choose **Return to workspace** to reset the task.
5. Repeat step 4 twice more, ending each time with **Return to workspace**. After the third return, an in-page card asks **You did this 3 times. Save it?** with five steps. Choose **Save shortcut**.
6. On the workspace, open the popup and choose **Run** on “Reports: Last 7 days, Support”. A status card follows the run to **Shortcut finished** and the report shows Inbox volume. Use **Delete** to remove it, and **Undo** to bring it back.
7. After edits, rebuild, reload the extension, and refresh the fixture. Inspect the worker on `chrome://extensions` for message and lifecycle issues.

Phase 2 captures the synthetic reporting workflow on explicitly enabled loopback origins. Chrome grants a loopback host pattern across ports, while ClickSaver checks consent for the exact origin before installing input listeners or accepting observations. The report has a **Preview report** action for same-document navigation and synthetic privacy test fields. Select **Disable on this site** to stop capture and clear the trace. The development profile, dependencies and generated bundle are ignored by Git.

## Packaging

`npm run release` runs the full test suite, then `npm run package`, then `npm run verify:package`, then `npm run web:build`, which copies the new ZIP into the website and checks the served file matches the release hash. Packaging writes `release/clicksaver-<version>.zip` with `manifest.json` at the root, `release/clicksaver-fixture-<version>.zip` with the built fixture and a dependency-free `serve-fixture.mjs`, and `release/RELEASE.json` with SHA-256 hashes and the build ID `<version>+<first 12 hash characters>`. Archives use sorted entries and fixed timestamps, so the same build gives the same bytes. Verification checks the hashes, extracts both archives, serves the fixture with the bundled server and completes the full loop in a fresh Chrome profile. `package.json` and `public/manifest.json` must carry the same version. Hand reviewers [these instructions](REVIEWER.md).

| Path | Ownership |
| --- | --- |
| `public/manifest.json` | MV3 manifest copied to the output |
| `src/background/` | Service worker |
| `src/popup/`, `src/app/`, `src/ui/` | React popup, dashboard and the pieces they share |
| `billing.config.json` | Payment settings shared by the extension and the website. Empty means Pro is open |
| `src/background/replay.ts`, `src/background/shortcuts.ts` | Run coordinator, saved shortcuts and suggestions |
| `src/content/` | Capture, target resolution and in-page prompt and status |
| `src/shared/` | Capture, step and shortcut contracts, and the pure matcher |
| `tests/fixtures/reporting/` | Local synthetic dashboard and reporting workflow |
| `tests/browser-smoke.test.mjs` | Isolated browser capture and consent test |
| `tests/replay.test.mjs`, `tests/loop.test.mjs`, `tests/detect.test.mjs`, `tests/site.test.mjs` | Replay recovery, variables, repair and handoff; full loop; matcher; routes, labels and event validation |
| `tests/web.test.mjs` | The website serves exactly the release ZIP and makes no unbacked claims |
| `assets/icon.svg`, `public/icons/` | Extension icon source and rendered PNGs (`node scripts/icons.mjs`) |
| `tests/engine.test.mjs`, `tests/dashboard.test.mjs`, `tests/product.test.mjs`, `tests/update.test.mjs`, `tests/restart.test.mjs` | Repeats, frames and cross-site; dashboard; popup and lists; extension update; browser restart |
| `tests/web-pages.test.mjs` | Every website page on desktop and phone under the production headers |
| `scripts/screens.mjs` | Product and store images from the real extension |
| `Launch/` | Store listing, launch posts, selling Pro |
| `web/` | Ten-page website (Vite, static), deployed to Vercel |
| `Later/` | Backlog and its status |
| `dist/` | Chrome-loadable artifact |
| `scripts/` | Release packaging, ZIP read and write, and the reviewer fixture server |
| `release/` | Frozen archives and `RELEASE.json`, ignored by Git |

## Website

`web/` is a static Vite site with no framework. `npm run web:sync` copies `release/clicksaver-<version>.zip` into `web/public/downloads/` (removing older ZIPs) and writes `web/src/release.json`, which the page reads for the download link, version, size and SHA-256. Run it after every `npm run package`; `npm run release` does it for you.

```sh
npm --prefix web ci
npm --prefix web run dev      # http://127.0.0.1:5180/
npm run web:build             # sync the ZIP, build web/dist, run tests/web.test.mjs
node scripts/og.mjs           # with the dev server running: re-render web/public/og.png
```

**Deploy to Vercel** (owner step): import the project, set **Root Directory** to `web`, keep the detected Vite preset (`npm run build`, output `dist`). `web/vercel.json` adds security headers and serves `/downloads/*.zip` as an attachment. Because Vercel builds only `web/`, commit `web/public/downloads/` and `web/src/release.json` after each release, or deploy from the CLI with `vercel --prod` inside `web/`.

Shared navigation and footer are in `web/src/partials/`, inserted at build time by `web/vite.config.js`. `npm run web:sync` also
writes `web/public/version.json`, which the extension's update check reads, and copies `billing.config.json` for the pricing card.

```sh
node scripts/screens.mjs light release/screens    # product shots and store images
node scripts/screens.mjs dark release/screens     # dark product shots
```

To test another Chromium browser, set `CLICKSAVER_CHROME` to its program file and run `npm run test:browser`.
