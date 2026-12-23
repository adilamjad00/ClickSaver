# Later: the backlog and its status

Written before the Silicon Valley Buildathon, worked through in 1.0.0 (December 23, 2026). Each file starts with what is
**built**, what is **ready for the owner**, and what is **not built**. Every item keeps the product rules: observations stay on device, typed values are never stored,
risky clicks stay with the user, and replay stops when it is unsure.

Files run from easiest to hardest:

| Level | File | What's in it |
| --- | --- | --- |
| 0 | [0-QUICK-WINS.md](0-QUICK-WINS.md) | Small polish that makes the free version feel finished |
| 1 | [1-PRO-FEATURES.md](1-PRO-FEATURES.md) | The $9 one-time Pro tier and what it unlocks |
| 2 | [2-LAUNCH-AND-GROWTH.md](2-LAUNCH-AND-GROWTH.md) | Payments, licensing, Web Store, website and distribution |
| 3 | [3-ADVANCED.md](3-ADVANCED.md) | Bigger engine work: loops, branching, multi-site, teams |
| — | [PARKED.md](PARKED.md) | Ideas we considered and set aside, with the reason |

How to use it: when an item starts, move it into `IMPLEMENTATION_PLAN.md` with acceptance checks, then record the
result in `PROGRESS.md`. Docs/ROADMAP.md stays the short validation plan (interviews, metrics); this folder is the
backlog.

Business decisions already made by the owner (Dec 13):

- The extension is free during the hackathon and installs from the website ZIP. No Chrome Web Store fee for now.
- The website is hosted on Vercel and will handle payments later.
- The planned paid tier is **$9 once, lifetime access**. No subscription.
