# Drafter

A web game for two friends who play EA FC Ultimate Team: they draft squad rules, play the match in EA FC, then enter the result. `specs/` is the source of truth for all behaviour.

## Rules

- Never implement behaviour that isn't in an approved spec on `main`.
- If code and spec disagree, stop and ask.
- Put the test case ID in every test name: `it('FTR-DRAFT-1-S1-T1 rejects a pick out of turn', ...)`. Tests of tooling and app shells have no test case, so they have no ID.
- Never merge a PR or push to `main`. The user's merge is the only approval; a comment or an earlier approval is not permission.
- Never invent a missing rule. Record it in the spec as `kind: question`. When the user answers, change it to `kind: decision` with the answer.
- While tasks are secret, the server never sends a player the opponent's task, dealt options or claim before the reveal.

## Commands

- `pnpm install` (Node 26 from `.nvmrc`, pnpm from `packageManager`, no Corepack)
- `pnpm dev:api` (port 3000), `pnpm dev:web` (port 5173)
- `pnpm db:up`, `pnpm db:down`: Postgres in Docker
- `pnpm lint`, `pnpm format`, `pnpm typecheck`, `pnpm test`, `pnpm spec:check`: run all but `format` before every PR
- `pnpm exec vitest run --project domain`: tests of one package

## Folders

- `apps/api`: NestJS
- `apps/web`: React and Vite
- `packages/domain`: pure TypeScript game logic; imports nothing but its own files
- `packages/spec-tools`: spec schema, `spec:check` and the PR check
- `specs/intents/<intent>/features/<feature>.yaml`: one file per feature

## Conventions

- TypeScript strict, ES modules, relative imports with the `.ts` or `.tsx` extension.
- Tests sit next to the code as `*.test.ts`. A `model_check` is a fast-check property.
- Statements are atomic, testable and start with "The system must". Avoid vague words such as "fast".
- Use a `model_check` only for real invariants.
- Dependencies of `packages/spec-tools` go in the root `package.json`, because its PRs can't touch the lockfile.

## Pull requests

Every PR description, whatever its kind (spec, code or no behaviour change), starts with a `## Changes` section: a few short bullet points in plain words saying what was changed. Lists of IDs don't replace it. The sections of the PR template follow it.

## Test-driven development

Every code change that adds or fixes behaviour follows these steps in order:

1. **Write the tests** for the feature or bug, before any implementation code.
2. **Prove they are red:** run them and show the failures. Each must fail because the behaviour is missing, not because of a typo or a broken setup. If a test passes already, say so; it proves nothing about the change.
3. **Implement** the feature or fix.
4. **Prove they are green:** run the tests again and show the result.

Put the red and green results in the PR description.

Never change a test to make it fit the code. If a test is wrong, stop, explain the mistake and the change you propose, and wait for the user's approval before editing it. This also covers deleting, skipping or loosening a test.

## Workflow: spec first, always

Status: `draft` can't be implemented, `approved` can once it is on `main`, `implemented` has code and tests.

1. **Propose** (skill `spec-propose`): a PR that touches only `specs/`. Describe the reason, the IDs added, changed or removed, the impact on code, and open questions.
2. **Approve:** the user reviews and merges.
3. **Implement** (skill `spec-implement`): after the merge, a separate code PR that lists its feature and statement IDs. One feature per PR, failing tests first. It sets the status to `implemented`.
4. **Verify:** CI passes, the user reviews and merges.

A spec PR that affects an `implemented` feature sets it back to `approved`.

Special cases:

- **Spec wrong or unclear during implementation:** stop and propose a spec change. Don't work around it.
- **Bug, code doesn't match the spec:** add a failing test with the test case ID, then fix the code. List the feature ID in the PR.
- **Bug, spec wrong or silent:** propose a spec change first.
- **No behaviour change:** no spec needed. Label the PR `no-spec` and explain why behaviour stays the same.
- **Changes to the checks** (`packages/spec-tools`, `.github/`, `.claude/`, `CLAUDE.md`, and the root `eslint.config.js` and `vitest.config.ts`): a PR with nothing else in it, labelled `no-spec`, with a `Stricter:` and a `Looser:` line in the description.
- **Script changes in the root `package.json`:** the file isn't protected, but its scripts run the checks. Call out every script change in the PR description.
