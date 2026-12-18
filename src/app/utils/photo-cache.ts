/**
 * Memory of the profile photos (avatars of agents, bots and users).
 *
 * The server answers 404 when a user or a bot has no photo, and the browser logs every 404 in the
 * console. Each avatar used to probe its photo on its own (message avatar, home agents,
 * conversation rows), so the same missing photo was asked several times at every opening.
 * Here every photo is asked once: requests for the same url share one probe, and the result
 * (exists or not) is kept in memory and in localStorage for PHOTO_CACHE_TTL_MS, so a missing photo
 * costs at most one 404 per browser per day and a photo uploaded later shows within a day.
 */

/** How long an answer (photo found or missing) is trusted: 24 hours. */
export const PHOTO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
/** localStorage key of the saved answers. */
export const PHOTO_CACHE_STORAGE_KEY = 'td-photo-cache';
/** At most this many answers are saved; the oldest go first. */
const MAX_SAVED = 300;

type Saved = Record<string, { ok: boolean; at: number }>;

const answers = new Map<string, { ok: boolean; at: number }>();
const pending = new Map<string, Promise<boolean>>();
let loaded = false;

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null; // storage blocked (third-party iframe, private mode)
  }
}

function load(now: number): void {
  if (loaded) return;
  loaded = true;
  try {
    const raw = storage()?.getItem(PHOTO_CACHE_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Saved;
    for (const [url, entry] of Object.entries(saved || {})) {
      if (entry && typeof entry.ok === 'boolean' && typeof entry.at === 'number' && now - entry.at < PHOTO_CACHE_TTL_MS) {
        answers.set(url, { ok: entry.ok, at: entry.at });
      }
    }
  } catch {
    // unreadable value: start empty, it is rewritten at the next answer
  }
}

function save(): void {
  const store = storage();
  if (!store) return;
  try {
    const newest = [...answers.entries()].sort((a, b) => b[1].at - a[1].at).slice(0, MAX_SAVED);
    store.setItem(PHOTO_CACHE_STORAGE_KEY, JSON.stringify(Object.fromEntries(newest)));
  } catch {
    // quota or blocked storage: the memory of this page still works
  }
}

/**
 * What is known about a photo without asking the server:
 * true = it exists, false = it is missing, undefined = not asked yet (or the answer expired).
 */
export function knownPhoto(url: string | null | undefined, now = Date.now()): boolean | undefined {
  if (!url) return false;
  load(now);
  const entry = answers.get(url);
  if (!entry) return undefined;
  if (now - entry.at >= PHOTO_CACHE_TTL_MS) {
    answers.delete(url);
    return undefined;
  }
  return entry.ok;
}

/**
 * Whether the photo exists: from memory when known, otherwise one probe shared by every caller
 * asking for the same url at the same time.
 */
export function resolvePhoto(url: string | null | undefined): Promise<boolean> {
  const known = knownPhoto(url);
  if (known !== undefined) return Promise.resolve(known);
  const key = url as string;
  let probe = pending.get(key);
  if (!probe) {
    probe = new Promise<boolean>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = key;
    }).then((ok) => {
      pending.delete(key);
      answers.set(key, { ok, at: Date.now() });
      save();
      return ok;
    });
    pending.set(key, probe);
  }
  return probe;
}

/** Forgets every answer (tests, or a user who just changed their photo). */
export function clearPhotoCache(): void {
  answers.clear();
  pending.clear();
  loaded = false;
  try {
    storage()?.removeItem(PHOTO_CACHE_STORAGE_KEY);
  } catch {
    // nothing to clear
  }
}
