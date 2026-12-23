import { avatarPlaceholder } from './utils';
import { avatarPlaceholder as coreAvatarPlaceholder } from 'src/chat21-core/utils/utils-user';

// Both copies must give the same initials: the rows use the core one, the home agents this one.
[['app', avatarPlaceholder], ['chat21-core', coreAvatarPlaceholder]].forEach(([where, fn]: [string, (n: string) => string]) => {
  describe(`avatarPlaceholder (${where})`, () => {
    it('never gives more than 2 initials (first and last word)', () => {
      expect(fn('Dario Vincenzo De Pascalis')).toBe('DP');
      expect(fn('Dario De Pascalis')).toBe('DP');
      expect(fn('Dario')).toBe('D');
    });

    it('skips spaces and symbols', () => {
      expect(fn('  mario   rossi  ')).toBe('MR');
      expect(fn('Mario - Support')).toBe('MS');
      expect(fn('élodie (web)')).toBe('ÉW');
    });

    it('gives an empty string without a name', () => {
      expect(fn('')).toBe('');
      expect(fn(undefined)).toBe('');
      expect(fn('- -')).toBe('');
    });
  });
});
