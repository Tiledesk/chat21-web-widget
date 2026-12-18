import { PHOTO_CACHE_STORAGE_KEY, PHOTO_CACHE_TTL_MS, clearPhotoCache, knownPhoto, resolvePhoto } from './photo-cache';

describe('photo-cache (memory of the profile photos)', () => {
  const realImage = window.Image;
  let probes: string[];
  let answer: boolean;

  beforeEach(() => {
    clearPhotoCache();
    probes = [];
    answer = false;
    (window as any).Image = function MockImage(this: any) {
      const self = this;
      Object.defineProperty(self, 'src', {
        set(v: string) {
          probes.push(v);
          setTimeout(() => (answer ? self.onload?.() : self.onerror?.()), 0);
        },
      });
      return self;
    } as any;
  });

  afterEach(() => {
    (window as any).Image = realImage;
    clearPhotoCache();
  });

  it('asks a missing photo once and then answers from memory', async () => {
    const url = 'https://stage/api/files?path=uploads/users/u1/images/photo.jpg';
    expect(await resolvePhoto(url)).toBe(false);
    expect(await resolvePhoto(url)).toBe(false);
    expect(knownPhoto(url)).toBe(false);
    expect(probes.length).toBe(1);
  });

  it('shares one request among callers asking the same photo together', async () => {
    answer = true;
    const url = 'https://x/photo.jpg';
    const all = await Promise.all([resolvePhoto(url), resolvePhoto(url), resolvePhoto(url)]);
    expect(all).toEqual([true, true, true]);
    expect(probes.length).toBe(1);
  });

  it('keeps the answers in localStorage and forgets them after 24 hours', async () => {
    const url = 'https://x/u2.jpg';
    await resolvePhoto(url);
    const saved = JSON.parse(localStorage.getItem(PHOTO_CACHE_STORAGE_KEY) as string);
    expect(saved[url].ok).toBe(false);
    expect(knownPhoto(url, Date.now() + PHOTO_CACHE_TTL_MS - 1000)).toBe(false);
    expect(knownPhoto(url, Date.now() + PHOTO_CACHE_TTL_MS + 1000)).toBeUndefined();
  });

  it('reads the saved answers after a reload of the widget', () => {
    const url = 'https://x/u3.jpg';
    localStorage.setItem(PHOTO_CACHE_STORAGE_KEY, JSON.stringify({ [url]: { ok: true, at: Date.now() } }));
    expect(knownPhoto(url)).toBe(true);
    expect(probes.length).toBe(0);
  });

  it('treats an empty url as no photo and an unreadable saved value as empty', async () => {
    expect(await resolvePhoto('')).toBe(false);
    clearPhotoCache();
    localStorage.setItem(PHOTO_CACHE_STORAGE_KEY, '{not json');
    expect(knownPhoto('https://x/u4.jpg')).toBeUndefined();
    expect(probes.length).toBe(0);
  });
});
