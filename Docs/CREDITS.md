# Credits, contributions and reuse

Devpost disclosure for ClickSaver, an individual entry by **Adil Amjad**.

## Contribution statement

**Adil Amjad (about 70%)** built ClickSaver. He came up with the product and wrote the case study. He designed how it works: the three-repeat detection, the privacy rules, what is asked on each run, the stop-when-unsure replay and the risky-click handoff. He set the scope and the acceptance checks, directed each build phase, tested it in Chrome on the demo site and on real sites, and made the calls on what shipped, what was cut and what comes later.

**Claude (Anthropic), through Claude Code (about 30%)**, was Adil's coding assistant. At his direction it wrote and refactored much of the TypeScript and test code, drafted documentation and the website, and produced the demo video from Adil's product, which it recorded running for real in Chrome.

The split is Adil's own estimate. Every change was reviewed and accepted by Adil.

## Third-party software

Versions are those installed for release 0.3.0, unchanged in 1.0.0. React, React DOM, Scheduler and the two fonts below ship inside the extension archive. The others are build and test tools.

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

The extension ships the Bricolage Grotesque and Geist fonts listed above, with their licences in `public/licenses/` (since 1.0.0; 0.3.0 shipped none). Its icon (`assets/icon.svg`, rendered to `public/icons/` by `scripts/icons.mjs`) and the website's mark, illustrations and social image were drawn for this project. The website's visual style takes general inspiration from modern one-page product sites; no text, images or code were copied. The reporting fixture and its data are synthetic and were made for this project. Example domains on the website use reserved `example` names.

No code, templates or assets from before the build window were reused.

## Demo video

Made with [HyperFrames](https://hyperframes.heygen.com) (HTML rendered to video, with GSAP). Every product shot is a screen recording or popup still of the real extension, release 0.3.0, running in Chrome on the synthetic reporting site. The recording script is `video/capture/capture.mjs`. The film uses the same Bricolage Grotesque and Geist fonts as the website, the ClickSaver mark, sound effects from Pixabay (Pixabay Content License) and Kenney.nl (CC0). Music: "Happy Beats / Business Moves Vol. 10" by Sascha Ende, [ende.app](https://ende.app/en), licensed [CC BY 4.0](https://ende.app/en/standard-license); the credit is also shown on the video's end card. Narration is synthetic, made on device with the open Kokoro-82M voice model (voice "af_heart"). The demo site's restyle and the on-screen cursor exist only in the recording.
