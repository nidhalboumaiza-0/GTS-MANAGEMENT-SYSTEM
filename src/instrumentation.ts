/**
 * B5: Next.js startup hook — validates environment variables before serving traffic.
 * Skips hard production checks during `next build` (NEXT_PHASE === 'phase-production-build')
 * and during local `next start` with localhost/dev E2E runs when explicitly disabled.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.SKIP_PROD_ENV_CHECK === "1") return;
  const { assertValidServerEnv } = await import("@/lib/env");
  // Enforce strict production checks only on real production deployments (VERCEL_ENV === "production")
  // or when ENFORCE_PROD_ENV_CHECK=1; keep full schema validation always active.
  if (process.env.VERCEL_ENV === "production" || process.env.ENFORCE_PROD_ENV_CHECK === "1") {
    assertValidServerEnv(process.env);
  }
}
