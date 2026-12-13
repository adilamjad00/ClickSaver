# ClickSaver workspace instructions

Start with README.md, Docs/PRODUCT.md, IMPLEMENTATION_PLAN.md and PROGRESS.md. Use Docs/README.md to find the relevant contract. Preserve the original case studies. Treat Docs/DECISIONS.md as the working design record.

Build the automatic three-occurrence detect → suggest → save → run loop first. Keep observations bounded and on device. Sanitize before capture data leaves the page context. Require explicit consent for site enablement, shortcut save and replay. Stop on uncertain replay outcomes and preserve user control. Use synthetic browser fixtures and approved sandbox accounts during verification.

Use TypeScript, React, Vite and Manifest V3 as specified. Verify through the normal unpacked extension flow when available and check the acceptance IDs touched. Record verified work and limitations in PROGRESS.md. Keep claims about implementation, tests and submission aligned with observed evidence.

For role profiles and reusable workflows, see Docs/AGENT_TOOLING.md. Delegate only when explicitly requested or authorized by the active task instructions.
