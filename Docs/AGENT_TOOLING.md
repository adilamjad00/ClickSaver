# Project agent tooling

Root [AGENTS.md](../AGENTS.md) holds shared repository instructions. [CLAUDE.md](../CLAUDE.md) imports them for Claude Code. The version-controlled definitions are project scoped.

| Surface | Location | Use |
| --- | --- | --- |
| Codex reviewers | `.codex/agents/*.toml` | Extension safety and QA evidence reviews |
| Codex skills | `.agents/skills/*/SKILL.md` | Invoke `$clicksaver-build-slice`, `$clicksaver-review`, or `$clicksaver-demo-evidence` |
| Claude Code reviewers | `.claude/agents/*.md` | Project roles visible in Claude Code's agent picker |
| Claude Code skills | `.claude/skills/*/SKILL.md` | Invoke `/clicksaver-build-slice`, `/clicksaver-review`, or `/clicksaver-demo-evidence` |

Reviewers take a specific change or evidence set and return findings without editing files. Follow the active task's delegation authorization. Start a fresh project session to check discovery if newly created definitions are absent. If discovery is unavailable, follow the written workflow directly.

Skills are mirrored so either client has the same instructions. Update both copies together and keep long-lived product specifications in Docs. This project uses the host's permission defaults and has zero local tool overrides, automatic hooks or credential configuration.

References · [Codex subagents](https://developers.openai.com/codex/subagents) · [Codex skills](https://developers.openai.com/codex/skills) · [Claude Code subagents](https://code.claude.com/docs/en/sub-agents) · [Claude Code skills](https://code.claude.com/docs/en/skills)
