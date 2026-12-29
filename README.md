# Drafter

A web game for two friends who play EA FC Ultimate Team. You draft squad **rules**, not players, so each of you fills the rules with cards you already own. Then you play the match in EA FC.

1. One player creates a room and shares the link.
2. You take turns. Each turn shows five rule cards, such as "LaLiga winger, max 84". Take one, then keep it or force it on your opponent. The draft ends when you both have 11.
3. Each of you gets three secret tasks, such as "score a chip", and keeps one.
4. You build your squads and play the match in EA FC.
5. You enter the score, and both confirm it.
6. Each of you privately marks your own task as completed or not.
7. Each of you makes one guess at the other's task.
8. Both tasks are revealed, and you confirm or dispute each other's claim.
9. A win gives 3 points and a draw 1 each. A completed task gives 1 to 3 points, unless your opponent guessed it.

**Status:** two players can create and join a room, return to it, and see when the other is offline. Nothing else in the game is implemented yet.

## Getting started

You need Node 26 (see `.nvmrc`), pnpm 12 and Docker.

```sh
pnpm install
pnpm db:up     # PostgreSQL in Docker, needed by the API
pnpm dev:api   # http://localhost:3000/health
pnpm dev:web   # http://localhost:5173
```

`pnpm db:down` stops PostgreSQL. The API applies its migrations at startup. To change the port or password, copy `.env.example` to `.env`. Docker Compose and `pnpm dev:api` both read it, and variables already set in your environment take priority. After changing `apps/api/src/db/schema.ts`, run `pnpm --filter @drafter/api db:generate` and commit the new migration.

| Command           | What it does                                 |
| ----------------- | -------------------------------------------- |
| `pnpm lint`       | ESLint and Prettier                          |
| `pnpm typecheck`  | TypeScript in every package                  |
| `pnpm test`       | All tests                                    |
| `pnpm spec:check` | Validates `specs/` and its link to the tests |
| `pnpm format`     | Formats every file                           |

## Structure

| Folder                | Content                                              |
| --------------------- | ---------------------------------------------------- |
| `specs`               | What the game must do                                |
| `apps/api`            | NestJS server                                        |
| `apps/web`            | React and Vite web app                               |
| `packages/domain`     | Game logic in pure TypeScript                        |
| `packages/spec-tools` | Spec schema, `spec:check` and the pull request check |

## Specs come first

The YAML files in `specs/` decide how the game behaves. Code follows them, never the other way round.

```
Spec
└─ Intent               why it matters to the player
   └─ Feature           one capability
      ├─ Statement      one testable rule: "The system must..."
      │  └─ Test case   given / when / then, verified by a test or a model check
      ├─ Consideration  a trade-off, risk, decision or open question
      └─ Diagram        Mermaid
```

A **test** checks one example. A **model check** uses fast-check to test that a property holds in every state it can reach through random actions.

Every behaviour change takes two pull requests:

1. **Spec PR:** changes only `specs/`. Merging it is the approval.
2. **Code PR:** implements one approved feature, tests first, and sets it to `implemented`.

| Status        | Meaning                                    |
| ------------- | ------------------------------------------ |
| `draft`       | Not ready, often because of open questions |
| `approved`    | Can be implemented once it is on `main`    |
| `implemented` | Has code, and a test for every test case   |

A bug where the code doesn't match the spec needs only a code PR with the feature ID. A change that keeps behaviour the same needs the `no-spec` label instead. Changes to the checks themselves (`packages/spec-tools`, `.github`, `.claude`, `CLAUDE.md`) need their own `no-spec` PR that says what becomes stricter and what becomes looser.

CI enforces this. The full rules are in [CLAUDE.md](CLAUDE.md), and Claude Code has two skills for them: `spec-propose` and `spec-implement`.
