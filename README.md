# ClickSaver

ClickSaver is a Chrome extension that notices a website chore you keep repeating and offers to save it as a one-click shortcut. There's no record button: after three matching runs on a site you've turned on, a small card asks whether to save the steps. Saved shortcuts run from the toolbar popup or with Alt+Shift+K.

**Status as of December 13, 2026 (Lahore)** · Release 0.3.0. ClickSaver can be turned on for any ordinary http(s) site the user chooses. Steps that change between repeats become questions asked on each run. A stopped run can be repaired by pointing at the new control. Risky clicks such as Pay, Send or Delete are handed back to the user. The extension is free and installs from the website ZIP with Load unpacked, with no Chrome Web Store listing. Automated Chrome tests cover the full loop on a local synthetic site, and a live test (`npm run test:live`) installs the ZIP from the website and learns and runs tasks on two real public practice sites. The demo recording and the Devpost submission remain.

- **Live website: <https://clicksaver123xyz.vercel.app>** · [60-second demo video](https://clicksaver123xyz.vercel.app/#film) · [source](web/) · [Reviewer instructions](Docs/REVIEWER.md)
- [Documentation index](Docs/README.md) · [Product requirements](Docs/PRODUCT.md)
- [Implementation plan](IMPLEMENTATION_PLAN.md) · [Progress and evidence](PROGRESS.md) · [Manual TODO](MANUAL_TODO.md)
- [Development and installation](Docs/DEVELOPMENT.md) · [Demo script](Docs/DEMO.md) · [Credits draft](Docs/CREDITS.md)
- [After the hackathon](Later/README.md): the backlog from quick wins to advanced, including the $9 lifetime Pro tier
- [Agent guidance](AGENTS.md) · [Claude Code](CLAUDE.md)
- Original case study by Adil Amjad · [Markdown](ClickSaver%20Case%20Study.md) · [PDF](ClickSaver%20Case%20Study.pdf)

```sh
npm ci && npm --prefix web ci
npm run release        # tests, package, archive check, website build with the new ZIP
npm --prefix web run dev
```
