import { createJSONStorage, type PersistOptions } from 'zustand/middleware';

export const DEFAULT_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface DraftLike {
  updatedAt: number;
}

/**
 * Zustand `persist` middleware config for wizard draft stores.
 *
 * - Persists to `local` (default) or `session` storage under `name`.
 * - Drops persisted state older than `ttlMs` (default 7 days) — prevents
 *   stale drafts from resurrecting after long absences.
 * - Merges saved partial into the current initial state on rehydrate.
 * - Optional `partialize` narrows what gets written (e.g. drop PII).
 *
 * Callers keep full control over the store shape and actions; this factory
 * only owns the persistence contract shared across features.
 */
export function withDraftPersist<T extends DraftLike>(
  name: string,
  options: {
    ttlMs?: number;
    version?: number;
    /** Which Web Storage to use. Default 'local'. Use 'session' for flows
     *  that hold PII inside an embedded/partner webview so the draft dies
     *  with the tab instead of lingering on a shared device. */
    storage?: 'local' | 'session';
    /** Narrow what gets persisted (e.g. strip PII). Defaults to persisting
     *  the whole state. */
    partialize?: (state: T) => T;
  } = {},
): PersistOptions<T> {
  const {
    ttlMs = DEFAULT_DRAFT_TTL_MS,
    version = 1,
    storage = 'local',
    partialize,
  } = options;
  return {
    name,
    version,
    storage: createJSONStorage(() =>
      storage === 'session' ? sessionStorage : localStorage,
    ),
    ...(partialize ? { partialize } : {}),
    merge: (persisted, current) => {
      if (!persisted || typeof persisted !== 'object') return current;
      const p = persisted as Partial<T>;
      const age = Date.now() - (p.updatedAt ?? 0);
      if (age > ttlMs) return current;
      return { ...current, ...p };
    },
  };
}
