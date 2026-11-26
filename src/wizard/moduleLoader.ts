import { lazy, type ComponentType } from 'react';

/**
 * Vite `import.meta.glob` collects every .tsx module under features/ at
 * build time. Non-eager glob keeps each in its own lazy chunk (matches the
 * per-page code-splitting we set up in Phase 1).
 */
const FEATURE_MODULES = import.meta.glob([
  '../features/*/*.tsx',
  '!../features/*/guards.tsx',
  // Colocated component tests (`*.test.tsx`) must never become prod chunks.
  '!../features/*/*.test.tsx',
]);

/**
 * Guards are eager-loaded because they render inline inside route JSX; making
 * them lazy would flicker a Suspense fallback on every guarded step render.
 * They are tiny (each file is a handful of `requireStep` factory calls).
 */
const GUARD_MODULES = import.meta.glob('../features/*/guards.tsx', {
  eager: true,
});

type FeatureModule = Record<string, unknown>;

const featureModulePath = (entry: string, filename: string) =>
  `../features/${entry}/${filename}.tsx`;

/**
 * Lazy-load `export const/function <exportName>` from
 * `src/features/<entry>/<filename>.tsx`. Throws at load time (not build time)
 * if the module or export is missing — RouteErrorBoundary catches this and
 * shows a retry UI.
 */
export function loadLazy<P = unknown>(
  entry: string,
  filename: string,
  exportName: string,
): ComponentType<P> {
  const key = featureModulePath(entry, filename);
  const loader = FEATURE_MODULES[key];
  if (!loader) {
    throw new Error(
      `[wizard] module not found: ${key} (looking for export "${exportName}")`,
    );
  }
  return lazy(async () => {
    const mod = (await loader()) as FeatureModule;
    const component = mod[exportName];
    if (!component) {
      throw new Error(
        `[wizard] export "${exportName}" not found in ${key} — check registry`,
      );
    }
    return { default: component as ComponentType<P> };
  });
}

/**
 * Warm the Vite module cache for a lazy feature page WITHOUT rendering
 * it. Callers (e.g. WizardLayoutRoute preloading the next step) can call
 * this once the current step mounts so the next navigation resolves
 * synchronously against the already-fetched chunk — avoiding React 19's
 * concurrent-transition stall where the previous page stays visible
 * while the next chunk downloads.
 *
 * Safe to call for a non-existent module (returns silently) and safe to
 * call many times (Vite dedupes to a single fetch). Fire-and-forget by
 * design: this is a perf hint, not a correctness path — a failed
 * preload will simply be retried by the `lazy()` render later.
 */
export function preloadFeatureModule(entry: string, filename: string): void {
  const key = featureModulePath(entry, filename);
  const loader = FEATURE_MODULES[key];
  if (!loader) return;
  void loader();
}

/**
 * Eagerly resolve a guard component from features/<entry>/guards.tsx. Returns
 * undefined if the module or export is missing — callers should treat that as
 * "no guard" and render the page directly.
 */
export function resolveGuard(
  entry: string,
  guardName: string,
): ComponentType<{ children: React.ReactNode }> | undefined {
  const key = `../features/${entry}/guards.tsx`;
  const mod = GUARD_MODULES[key] as FeatureModule | undefined;
  const guard = mod?.[guardName];
  return guard as ComponentType<{ children: React.ReactNode }> | undefined;
}
