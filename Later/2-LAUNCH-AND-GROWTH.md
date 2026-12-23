# Level 2: launch, payments and growth

## Status in 1.0.0

| # | Status | Notes |
| --- | --- | --- |
| 2.1 | Ready for the owner | The checkout button appears once `billing.config.json` is filled in. See [Selling Pro](../Launch/SELLING_PRO.md) |
| 2.2 | Built, not tried with Polar | Activate, remove and device limit pass unit tests against a fake server |
| 2.3 | Ready for the owner | [Listing text, answers and images](../Launch/STORE_LISTING.md) |
| 2.4 | Built | A button in Settings. Nothing is checked in the background |
| 2.5 | Built | Privacy, terms, changelog and support pages. Refund terms are missing until Pro is sold |
| 2.6 | Not built | Needs a form provider and a privacy notice |
| 2.7 | Ready for the owner | [Posts](../Launch/POSTS.md) |
| 2.8 | Built | Twelve recipes and a practice site |
| 2.9 | Not built | Needs a server and an owner decision on telemetry |
| 2.10 | Edge tested | The browser suite passes on Edge. Brave and Arc are untested |
| 2.11 | Not built | A separate port and store |

The original plan follows.

| # | Item | Plan | Open questions |
| --- | --- | --- | --- |
| 2.1 | **Payments on the website** | Merchant-of-record checkout (Lemon Squeezy, Paddle or Gumroad) linked from the Pricing card. The provider handles tax and receipts | Which provider pays out to the owner's country; refund window (14 days suggested) |
| 2.2 | **License keys** | Provider issues a key; the extension validates it once with the provider's license API and stores the result locally | This is the first network call the extension would make: needs a privacy-policy update, a host permission for one API origin, and a clear "Activate" button. No other data sent |
| 2.3 | **Chrome Web Store listing** | One-time $5 developer fee; auto-updates; trust signal | Store review of `http://*/*` optional permissions; privacy questionnaire; screenshots |
| 2.4 | **Auto-update for ZIP installs** | Until the store listing: a "New version available" line in the popup that links to the website | Must not phone home silently; show the version on the website and compare only when the user opens the popup and agrees |
| 2.5 | **Website: changelog, privacy policy and terms pages** | Needed before taking money | Privacy policy text can grow from Docs/PRIVACY.md |
| 2.6 | **Website: waitlist for Pro** | Email capture for launch day | Needs a form provider and a privacy notice; the page has no forms today on purpose |
| 2.7 | **Launch** | Product Hunt, Hacker News "Show HN", r/chrome_extensions, indie maker communities | Prepare a 30-second screen recording on a demo site |
| 2.8 | **Ready-made recipes** | A gallery of example shortcut shapes for common admin tasks | Recipes contain no user data; they are templates the user still has to repeat or confirm |
| 2.9 | **Opt-in usage counts** | Count of shortcuts saved and runs, nothing else | See Docs/ROADMAP.md: separate opt-in, documented fields, no labels or routes |
| 2.10 | **Other Chromium browsers** | Test Edge, Brave and Arc with Load unpacked, then their stores | Edge Add-ons is free to publish |
| 2.11 | **Firefox port** | MV3 on Firefox | `scripting.registerContentScripts` and optional host permission differences |
