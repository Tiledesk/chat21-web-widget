import { DateAgoPipe, formatDateAgo, setDateAgoLanguage } from './date-ago.pipe';

describe('DateAgoPipe', () => {
  const now = new Date('2026-12-18T12:00:00Z').getTime();
  const ago = (seconds: number) => now - seconds * 1000;

  afterEach(() => setDateAgoLanguage(undefined));

  it('create an instance', () => {
    const pipe = new DateAgoPipe();
    expect(pipe).toBeTruthy();
  });

  // the browser can put narrow no-break spaces (fr): compare with plain spaces
  const plain = (text: string) => text.replace(/\s/g, ' ');

  it('writes the time in the widget language, not always in English', () => {
    expect(plain(formatDateAgo(ago(120), 'it', now))).toBe('2 min fa');
    expect(plain(formatDateAgo(ago(120), 'en', now))).toBe('2 min. ago');
    expect(plain(formatDateAgo(ago(120), 'es', now))).toBe('hace 2 min');
    expect(plain(formatDateAgo(ago(120), 'fr', now))).toBe('il y a 2 min');
  });

  it('keeps the dayjs thresholds', () => {
    expect(formatDateAgo(ago(10), 'it', now)).toBe('adesso');
    expect(formatDateAgo(ago(10), 'en', now)).toBe('now');
    expect(formatDateAgo(ago(60), 'it', now)).toBe('1 min fa');
    expect(formatDateAgo(ago(2 * 3600), 'it', now)).toBe('2 h fa');
    expect(formatDateAgo(ago(26 * 3600), 'it', now)).toBe('ieri');
    expect(formatDateAgo(ago(3 * 86400), 'it', now)).toBe('3 gg fa');
  });

  it('a clock a little ahead does not show a future time', () => {
    expect(formatDateAgo(now + 5000, 'it', now)).toBe('adesso');
  });

  it('accepts a language with an underscore and falls back on an unknown one', () => {
    setDateAgoLanguage('pt_BR');
    expect(new DateAgoPipe().transform(Date.now() - 120000)).toBe('há 2 min.');
    expect(() => formatDateAgo(ago(120), 'not a language!', now)).not.toThrow();
  });

  it('leaves empty and invalid values as they are', () => {
    const pipe = new DateAgoPipe();
    expect(pipe.transform(undefined)).toBeUndefined();
    expect(formatDateAgo('not a date', 'it', now)).toBe('not a date');
  });
});
