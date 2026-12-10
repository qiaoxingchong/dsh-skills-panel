# AGENTS.md

## Agent skills

### Issue tracker

Issues live as markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles, each label string equal to its role name. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Coding standards

Judgement calls (文案口径、术语一致、payload 两端、夹具与断言) live in `CODING_STANDARDS.md`, enforced by the Standards axis of `/code-review`. Mechanical rules are already checks: `npm run check` locally, the CI job on push.
