# Manual TODO

## Release 1.0.0 · Launch steps for the owner, in order

**Before publishing**

- [ ] Install `release/clicksaver-1.0.0.zip` in your own Chrome (Load unpacked) and use it on a real site for a day. Allow Chrome's site prompt yourself: the automated tests grant it in settings.
- [ ] Set one reminder a few minutes ahead and check that the notification appears and opens the right page.
- [ ] If you have two computers, turn on Chrome sync on both and check that a shortcut arrives. Extension IDs differ between unpacked folders, so this works fully only from the store.
- [ ] Read `web/privacy` and `web/terms`. They are written to match the code, and are not legal advice.
- [ ] Choose a support address. Until then the site points to public GitHub issues.
- [ ] Confirm the name ClickSaver is free to use, and add a licence file to the public repository if you want one.

**Publish**

- [x] Commit, push and deploy the website. Done December 23 at the owner's request, and checked on the live address. A push to `main` deploys it.
- [ ] Register a Chrome Web Store developer account and paste from [Store listing](Launch/STORE_LISTING.md). Upload the ZIP and the images.
- [ ] After approval, point the website's download button at the store page and change the FAQ answer about the store.
- [ ] Optional: the same ZIP on Edge Add-ons.
- [ ] Record a new film. The current one shows the 0.3.0 popup.
- [ ] Post from [Posts](Launch/POSTS.md).

**Sell Pro, when you are ready**

- [ ] Follow [Selling Pro](Launch/SELLING_PRO.md): Polar account, $9 product, sandbox purchase, live values, refund terms.

The sections below are from the hackathon.

Current work can continue through the fixture and automated Chrome checks. Owner actions below apply when the linked phase reaches them. See [Progress](PROGRESS.md) for engineering tasks.

## Phase 2 · Optional desktop permission check

- [ ] In a never-used Chrome test profile, use [Development](Docs/DEVELOPMENT.md) to load the fixture. Click **Enable on this site**, deny the first Chrome prompt, and confirm learning stays off. Open the popup again, retry, and allow it. The automated test covers consent and capture with a pre-authorized browser host, so this check covers the native dialog itself.

## Phase 4 · Optional keyboard check

- [ ] In a visible Chrome window, follow steps 4–6 in [Development](Docs/DEVELOPMENT.md). When the suggestion appears, press Tab until **Save shortcut** has a visible focus ring, then press Escape. Confirm the card closes and focus returns to the page control you left. Escape and focus return are automated, so this check covers the visible focus ring.

## Phase 5 · Research

Descoped by the owner December 13. The [tester kit](Docs/TESTER_KIT.md) stays for testing after the event.

## Release 0.3.0 · Owner checks before the demo

- [x] **Real site.** Done December 13, reported working by the owner. In a fresh Chrome profile, install `release/clicksaver-0.3.0.zip` with Load unpacked. On a site you use with a test or sandbox account (no real customers or payments), press **Enable on this site**, allow Chrome's prompt, and repeat a short task three times. Confirm the card appears, Save, then Run. Note the site and result in [Progress](PROGRESS.md). The live test covers two public practice sites, not a site behind a login.
- [x] **Look and feel.** Done December 13 by the owner. Open the popup and the in-page card on the fixture and say if anything feels off. Screenshots are not part of the automated checks.
- [x] **Shortcut key.** Done December 13 by the owner. Press Alt+Shift+K on a page. If another extension already uses it, Chrome leaves it unassigned; set it at `chrome://extensions/shortcuts`.

## Website · Owner steps

- [x] Look at the site locally: `npm --prefix web run dev`, then open `http://127.0.0.1:5180/`.
- [x] Deploy to Vercel. Done December 13 at the owner's request: project `clicksaver`, production <https://clicksaver-theta.vercel.app>, deployed from `web/` with the Vercel CLI. The project is not connected to GitHub, so pushes don't redeploy; run `vercel deploy --prod` in `web/` after each release, or connect the repo in the Vercel dashboard with Root Directory `web`. Later on December 13 the owner replaced that project with `clicksaver123xyz`, connected to GitHub `main` with Root Directory `web`, so a push to `main` now deploys. The old address returns `DEPLOYMENT_NOT_FOUND`. The site is now <https://clicksaver123xyz.vercel.app>.
- [x] On the live URL, press **Download**, check the file's SHA-256 matches the hash on the page (`Get-FileHash .\clicksaver-0.3.0.zip`), and install it with the four steps on the page.
- [ ] Add the live URL to the Devpost submission and the demo video description.
- [ ] Payments: nothing to do for the event. The Pro card says "Not on sale yet". See [Later](Later/2-LAUNCH-AND-GROWTH.md).

## Phase 6 · Buildathon and launch

- [x] Sign into your Devpost account and confirm student eligibility, the organizer’s current rules, and the deadline. Joined, as reported by the owner December 13.
- [x] Confirm the real authorship, individual contributions, AI assistance and earlier code or asset reuse. Edit the items marked **Owner to confirm** in [Credits](Docs/CREDITS.md).
- [ ] Load `release/clicksaver-0.3.0.zip` by following [Reviewer instructions](Docs/REVIEWER.md) in a visible Chrome window and confirm they work as written. This also covers the native Allow dialog check.
- [x] Record the demo with the [demo script](Docs/DEMO.md).
- [ ] Review the final demo and submission packet. Submit from your account or give explicit authorization once the packet and rules are verified.
- [ ] Confirm the product name before the website goes public and before any Chrome Web Store release.
