# Credits, contributions and reuse

Draft for the Devpost disclosure. The owner must confirm the items marked **Owner to confirm** before submission.

## Contribution statement

**Owner to confirm.** The product concept and case study are by Adil Amjaz. The workspace has project instructions for AI coding agents (Claude Code and Codex). Phases 3–6 and release 0.3.0 were implemented December 13, 2026 by Claude Code (Anthropic) at the owner's direction. That work covers replay, detection, shortcut management, real-site support, variables, repair, the extension redesign, the icon, the website, tests, packaging and these documents. Confirm who or what wrote phases 1–2 and the documentation baseline, the review you performed, and whether the event rules require AI-assistance disclosure.

## Third-party software

Versions are those installed for release 0.3.0. Only React, React DOM and Scheduler ship inside the extension archive. The others are build and test tools.

| Package | Version | License | Use |
| --- | --- | --- | --- |
| react | 19.3.1 | MIT | Popup UI, bundled |
| react-dom | 19.3.1 | MIT | Popup UI, bundled |
| scheduler | 0.28.0 | MIT | React dependency, bundled |
| vite | 7.3.8 | MIT | Build and fixture tooling |
| typescript | 5.9.3 | Apache-2.0 | Type checking |
| puppeteer-core | 24.43.1 | Apache-2.0 | Browser tests |
| @types/chrome, @types/react, @types/react-dom, @types/node | 0.1.43, 19.3.3, 19.3.0, 22.20.8 | MIT | Type definitions |

The website in `web/` ships these fonts, self-hosted, and is built with Vite 7.3.8:

| Package | Version | License | Use |
| --- | --- | --- | --- |
| @fontsource-variable/bricolage-grotesque | 5.3.2 | SIL OFL 1.1, © 2022 The Bricolage Grotesque Project Authors | Website headings |
| @fontsource-variable/geist | 5.3.1 | SIL OFL 1.1, © 2024 The Geist Project Authors | Website body text |
| @fontsource-variable/geist-mono | 5.3.1 | SIL OFL 1.1, © 2024 The Geist Project Authors | Website code and labels |

The release ZIP writer, fixture server, in-page UI and website scripts are written for this project without third-party code.

## Assets

The extension ships no fonts or images. Its icon (`assets/icon.svg`, rendered to `public/icons/` by `scripts/icons.mjs`) and the website's mark, illustrations and social image were drawn for this project. The website's visual style takes general inspiration from modern one-page product sites; no text, images or code were copied. The reporting fixture and its data are synthetic and were made for this project. Example domains on the website use reserved `example` names.

**Owner to confirm.** List any earlier code, templates or assets reused from before the build window.
