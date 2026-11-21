# Contributing to RepoScope

Thanks for helping out! This guide covers how to set up, the code rules, and how to send changes.

## Setup

```bash
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
npm run dev
```

## Workflow

1. Open or pick an issue so work isn't duplicated.
2. Create a feature branch from `main`: `feat/<short-name>`, `fix/<short-name>`, `chore/<short-name>`.
3. Make small, focused commits using [Conventional Commits](https://www.conventionalcommits.org/):
   - `feat(api): collect issue response times`
   - `fix(web): handle empty trend data`
   - `chore: bump dependencies`
   - Common types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`.
4. Before pushing, run:
   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```
5. Open a PR and fill in the template. CI must pass before merge.

## Code rules

- **TypeScript strict, no `any`.** Use `unknown` and narrow it, or define a zod schema.
- **Secrets only via environment variables.** Never commit `.env` files; add new variables to the matching `.env.example` with a comment.
- **Facts, not scores, in code.** GitHub collectors return raw facts. Scoring and explanations come from the LLM, and its output is validated with zod schemas in `packages/shared`.
- **Simple and readable over clever.** Comments explain _why_, not _what_.
- **Tests for logic.** Any function with branching or data transformation gets a Vitest test next to it (`foo.ts` → `foo.test.ts`).
- Formatting is handled by Prettier (`npm run format`).

## Project layout

- `apps/web` – Next.js frontend
- `apps/api` – Express API (`src/server.ts`) and BullMQ/cron worker (`src/worker.ts`)
- `packages/shared` – zod schemas and types shared by both

## Reporting security issues

Please don't open a public issue for security problems. Email the maintainers or use GitHub's private vulnerability reporting instead.
