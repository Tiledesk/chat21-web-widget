/**
 * getColorBck
 * @param str
 */
export function getColorBck(str: string): string {
    const arrayBckColor = ['#E17076', '#7BC862', '#65aadd', '#a695e7', '#ee7aae', '#6ec9cb', '#faa774'];
    let num = 0;
    if (str) {
        const code = str.charCodeAt((str.length - 1));
        num = Math.round(code % arrayBckColor.length);
    }
    return arrayBckColor[num];
}

/**
 * avatarPlaceholder
 * @param name
 */
export function avatarPlaceholder(name: string): string {
  // at most 2 initials (first and last word): 3 letters, e.g. "DVD", did not fit in the circle.
  // Only letters and digits count, so "Mario - Support" gives "MS" and not "M-".
  const words = (name || '').trim().split(/\s+/)
    .map(word => Array.from(word).find(ch => /[\p{L}\p{N}]/u.test(ch)))
    .filter(Boolean) as string[];
  if (words.length === 0) {
    return '';
  }
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : '';
  return (first + last).toUpperCase();
}

/**
 * getImageUrlThumbFromFirebasestorage
 * @param uid
 * @param FIREBASESTORAGE_BASE_URL_IMAGE
 * @param urlStorageBucket
 */
export function getImageUrlThumbFromFirebasestorage(
    uid: string,
    FIREBASESTORAGE_BASE_URL_IMAGE: string,
    urlStorageBucket: string
): string {
    const imageurl = FIREBASESTORAGE_BASE_URL_IMAGE + urlStorageBucket + uid + '%2Fthumb_photo.jpg?alt=media';
    return imageurl;
}
