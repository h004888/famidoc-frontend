# Disable Instant Navigation Validation on `(dashboard)` Routes

`famidoc-frontend` enables `cacheComponents: true` and `partialPrefetching: true` in `next.config.ts` (Next.js 16.4.6), while `src/app/(dashboard)/layout.tsx` wraps `{children}` inside `<Suspense fallback={null}><ServerAuthSessionBoundary>` and client-side role/verification/subscription gates. Because `ServerAuthSessionBoundary` reads request-time session cookies (`readServerAuthSession()`), Next.js suspends the subtree to `fallback={null}` during Instant Navigation validation, dropping child page segments from rendering and failing validation (`instant-unrendered-segment`). We decided to opt authenticated `(dashboard)` routes out of Instant Navigation validation by exporting `export const instant = false;` on `(dashboard)/layout.tsx` and dashboard `page.tsx` segments rather than refactoring the entire auth-gated shell for static prefetching.

## Considered Options

- **Refactor `(dashboard)/layout.tsx` to render a static shell (`[render]`)**: Allow `{children}` to render without blocking behind `<Suspense fallback={null}>` and `ServerAuthSessionBoundary`. Rejected for now because all dashboard routes require authenticated session context, role/verification/subscription gates, and would require substantial shell & loading-state refactoring across all roles.

## Consequences

- Any newly added `page.tsx` under `src/app/(dashboard)/` must also export `export const instant = false;` (unless `(dashboard)/layout.tsx` is later refactored to render a static shell).
- Prefetching and navigation for `(dashboard)` routes fall back to standard dynamic/client-rendered behavior instead of Instant Navigation static shells.
