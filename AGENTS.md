<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

<!-- bmad:context -->
<!-- Verified 2026-12-09 against 8f48324. Managed by bmad-project-context; edits inside this block are replaced on refresh. Keep anything you want preserved outside the markers. -->

## famidoc-frontend

FamiDoc web frontend built with Next.js `16.4.6`, React `19.3.0`, TypeScript, Tailwind CSS v4, Vitest, and Playwright. Shared domain terminology lives in `../GLOSSARY.md`; architecture decisions and plans live in `docs/adr/` and `docs/plans/`.

## Policy

- Never push directly to `main` or `dev`; commit and push only on branch `hungpx`.
- Never hand-edit `.next/`, `out/`, `build/`, `next-env.d.ts`, or `tsconfig.tsbuildinfo`.
- Keep the `nextjs-agent-rules` and `nextjs-agent-feedback` blocks in `AGENTS.md` intact outside `<!-- bmad:context -->`; `next dev` regenerates them.

## Where things are

- Auth, role, and subdomain routing (`proxy.ts`, not `middleware.ts`): `src/proxy.ts`
- API clients and response envelope helper: `src/lib/api/http-client.ts`, `src/lib/api/server-client.ts`, `src/lib/api/envelope.ts`
- Architecture decision records and deployment guide: `docs/adr/`, `docs/deployment/dokploy-ghcr-setup.md`

## Running and verifying

- CI builds on Node `22` (`Dockerfile` uses Node `24`); install dependencies with `npm ci --legacy-peer-deps`, not plain `npm ci`.
- `npm test` runs `vitest run` with MSW (`src/test/setup.ts`); `npm run test:e2e` runs Playwright (`e2e/`) and auto-starts `npm run dev -- --port 3000` if nothing is listening.
- Use `orca-cli` to open a terminal tab when running or controlling the dev server, or ask the user to start it.

## Conventions that differ from defaults

- Export `export const instant = false;` on every `page.tsx` under `src/app/(dashboard)/` (per `docs/adr/0001-disable-instant-navigation-on-dashboard-routes.md`), because `cacheComponents` and `partialPrefetching` are enabled in `next.config.ts`.
- Unwrap backend responses with `unwrapApiEnvelope<T>()` from `src/lib/api/envelope.ts` and route browser API calls through `src/lib/api/http-client.ts` (which handles token refresh).
- Lock partner facility legal profile edits in both `LEGAL_SUBMITTED` and `ACTIVE` states (`docs/adr/0002-lock-facility-legal-profile-after-submission.md`), and place Force Majeure Doctor Replacement UI in `/facility/coordination/[id]` and `/facility/doctors`, not `/facility/contracts` (`docs/adr/0003-place-force-majeure-doctor-replacement-outside-contracts-list.md`).

<!-- /bmad:context -->
