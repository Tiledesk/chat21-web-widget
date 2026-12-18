import { Pipe, PipeTransform } from '@angular/core';

/**
 * Relative time ("2 minuti fa", "ieri") in the widget language.
 *
 * It used dayjs().fromNow(), but no dayjs locale file was ever imported, so the text was
 * always English whatever the widget language. Intl.RelativeTimeFormat is built into the
 * browser: it knows every language (also the ones that come from the server) and adds no
 * weight to the bundle. The thresholds are the ones dayjs used, so the times do not change.
 */

let dateAgoLanguage: string | undefined;

// under a minute: the word of the mockups ("adesso") for the languages of the widget; Intl would
// say "ora", which in Italian also means "hour". Other languages: Intl ("now", "jetzt"...)
const NOW_WORDS: Record<string, string> = { it: 'adesso', en: 'now', es: 'ahora', fr: 'maintenant' };
const formatters = new Map<string, Intl.RelativeTimeFormat>();

/** Called once the widget language is known (app.component, after initI18n). */
export function setDateAgoLanguage(lang: string | undefined): void {
  dateAgoLanguage = lang ? lang.replace('_', '-') : undefined;
}

function getFormatter(lang: string | undefined): Intl.RelativeTimeFormat {
  const key = lang || '';
  let rtf = formatters.get(key);
  if (!rtf) {
    try {
      // short: "2 min fa", "3 h fa" (mockup 18/12/2026); "ieri" stays a word (numeric: auto)
      rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto', style: 'short' });
    } catch {
      // unknown language tag: the browser language
      rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' });
    }
    formatters.set(key, rtf);
  }
  return rtf;
}

/** Same thresholds as dayjs relativeTime ("a few seconds", "a minute", "2 minutes"...). */
export function formatDateAgo(value: any, lang?: string, now: number = Date.now()): string {
  const time = new Date(value).getTime();
  if (isNaN(time)) {
    return value;
  }
  const rtf = getFormatter(lang);
  const seconds = (now - time) / 1000;   // > 0 in the past
  const sign = seconds < 0 ? 1 : -1;     // Intl wants negative numbers for the past
  const s = Math.abs(seconds);
  const minutes = s / 60;
  const hours = minutes / 60;
  const days = hours / 24;

  if (s < 45) {
    const base = (lang || (typeof navigator !== 'undefined' ? navigator.language : '') || '').toLowerCase().split('-')[0];
    return NOW_WORDS[base] || rtf.format(0, 'second');           // "adesso", "now"
  } else if (s < 90) {
    return rtf.format(sign * 1, 'minute');
  } else if (minutes < 45) {
    return rtf.format(sign * Math.round(minutes), 'minute');
  } else if (minutes < 90) {
    return rtf.format(sign * 1, 'hour');
  } else if (hours < 22) {
    return rtf.format(sign * Math.round(hours), 'hour');
  } else if (hours < 36) {
    return rtf.format(sign * 1, 'day');                          // "ieri"
  } else if (days < 26) {
    return rtf.format(sign * Math.round(days), 'day');
  } else if (days < 46) {
    return rtf.format(sign * 1, 'month');
  } else if (days < 320) {
    return rtf.format(sign * Math.max(2, Math.round(days / 30.4)), 'month');
  } else if (days < 548) {
    return rtf.format(sign * 1, 'year');
  }
  return rtf.format(sign * Math.round(days / 365), 'year');
}

@Pipe({
    name: 'dateAgo',
    pure: true,
    standalone: false
})
export class DateAgoPipe implements PipeTransform {

  transform(value: any, args?: any): any {
    if (value) {
      value = formatDateAgo(value, dateAgoLanguage);
    }
    return value;
  }

}
