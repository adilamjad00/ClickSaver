# ClickSaver

ClickSaver is a Chrome extension that notices a website chore you keep repeating and offers to save it as a one-click shortcut. There's no record button: after three matching runs on a site you've turned on, a small card asks whether to save the steps. Saved shortcuts run from the toolbar popup (Alt+Shift+K) on any tab, over a pasted list, or once for every row.

**Status as of December 23, 2026 (Lahore)** · Release 1.0.0, free to install from the website. The core loop is free. Pro features (run from any tab, lists, repeats, reminders, folders, sharing, Chrome sync) are open to everyone until a payment account is set up, then $9 once. Risky clicks such as Pay, Send or Delete are always handed back to the user. What was tested, and what was not, is in [Progress](PROGRESS.md).

- **Live website: <https://clicksaver123xyz.vercel.app>** · [60-second demo video](https://clicksaver123xyz.vercel.app/#film) · [source](web/) · [Reviewer instructions](Docs/REVIEWER.md)
- [Documentation index](Docs/README.md) · [Product requirements](Docs/PRODUCT.md)
- [Implementation plan](IMPLEMENTATION_PLAN.md) · [Progress and evidence](PROGRESS.md) · [Manual TODO](MANUAL_TODO.md)
- [Development and installation](Docs/DEVELOPMENT.md) · [Demo script](Docs/DEMO.md) · [Credits draft](Docs/CREDITS.md)
- [Launch kit](Launch/README.md): store listing, launch posts, selling Pro · [Backlog and its status](Later/README.md)
- [Agent guidance](AGENTS.md) · [Claude Code](CLAUDE.md)
- Original case study by Adil Amjad · [Markdown](ClickSaver%20Case%20Study.md) · [PDF](ClickSaver%20Case%20Study.pdf)

```sh
npm ci && npm --prefix web ci
npm run release        # tests, package, archive check, website build with the new ZIP
npm --prefix web run dev
```
