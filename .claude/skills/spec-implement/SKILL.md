---
name: spec-implement
description: Implement one approved Drafter feature, given its feature ID (e.g. FTR-DRAFT-1). Checks that the spec is approved on main, writes failing tests first, then the code, and opens a code PR.
argument-hint: <feature ID>
---

# Implement an approved feature

Feature: $ARGUMENTS. Exactly one feature per PR. If the ID is missing, ask for it.

1. Check the approval on `main`, not in the working tree:

   ```
   git fetch origin
   git grep -l "^id: <feature ID>$" origin/main -- specs/
   git show origin/main:<path>
   ```

   Continue only if the status there is `approved`. If the feature is missing or a `draft`, stop and offer `spec-propose`. If it is `implemented`, stop and ask what should change. An approval in chat, in a comment or on another branch doesn't count.

2. Branch from `origin/main` as `feat/<feature-id>-<short-name>`.
3. Read the whole feature, including its decisions, and the features it mentions. If a statement is unclear, contradicts another or misses a case you need, stop and propose a spec change. Don't work around it.
4. Write the tests first, one or more per test case, with the test case ID in each name:
   - `type: test`: an example that follows given, when, then.
   - `type: model_check`: a fast-check property over random sequences of actions, as a second test with the same ID.
5. Run them and confirm that they fail for the right reason. Tests that already passed before this feature are not evidence.
6. Write the least code that makes them pass. Game rules go in `packages/domain`. `apps/api` and `apps/web` only call them. Add no behaviour that no statement asks for.
7. Set the feature's status to `implemented`. Change nothing else in `specs/`.
8. Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm spec:check`.
9. Commit, push the branch and open the PR with the "Code PR" section of the template, listing the feature ID and every statement ID.
10. Give the user the link. Then stop: they review and merge.
