---
name: spec-propose
description: Turn a rough idea, a rule change or an answer to an open question into a spec PR for Drafter. Use for any behaviour change before code is written, including bugs where the spec is wrong or silent, and to approve a draft feature.
---

# Propose a spec change

The result is an open PR that touches only `specs/`. Write no code, and never merge it.

1. Run `git fetch origin` and branch from `origin/main` as `spec/<short-name>`.
2. Read `specs/spec.yaml` and every feature the idea could touch. Search for the words the idea uses, because another intent may already cover it.
3. Edit the specs:
   - Extend an existing feature if it is the same capability. Otherwise add a feature file with the next free ID and `status: draft`.
   - Never reuse or renumber an ID. A removed ID stays retired.
   - Write one rule per statement, starting with "The system must". Give each at least one test case with given, when, then and `verify`.
   - Add a `model_check` only for a property that holds in every reachable state.
   - If the idea leaves a rule open, don't choose one. Add a consideration with `kind: question`.
   - If the user answered a question, change it to `kind: decision` with the answer, keep its ID, and add the statements that follow from it.
4. Set the status:
   - An `implemented` feature whose behaviour changes goes back to `approved`.
   - Set `approved` only if the user asked for it and the feature has no open question.
5. Search the code for the changed IDs to describe the impact.
6. Run `pnpm format` and `pnpm spec:check`. Confirm that `git diff --name-only origin/main` lists only `specs/`.
7. Commit, push the branch and open the PR with the "Spec PR" section of the template: reason, IDs added, changed or removed, impact on existing code, open questions.
8. Give the user the link and the open questions, most important first. Then stop: only their merge approves the spec.
