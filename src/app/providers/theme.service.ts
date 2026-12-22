import { DOCUMENT } from '@angular/common';
import { Inject, Injectable } from '@angular/core';
import { Globals } from '../utils/globals';
import { convertColorToRGBA, normalizeColorToHex } from '../../chat21-core/utils/utils';

/**
 * Values that mean "not customized": the widget's defaults (utils/globals.ts) and the
 * ones it had before the redesign, which the dashboard still uses as defaults (it does
 * not save a color equal to its default). Hex, lower case.
 */
const NOT_CUSTOMIZED_COLORS: Record<string, string[]> = {
  themeColor: ['#0056ba', '#1359bd', '#2b50e8', '#2a6ac1'],
  themeForegroundColor: ['#ffffff'],
  bubbleSentBackground: ['#0056ba', '#1359bd', '#2b50e8', '#2a6ac1'],
  bubbleReceivedBackground: ['#f4f6fa', '#f5f5f5'],
  bubbleReceivedTextColor: ['#292929', '#1a2234', '#06132b'],
  buttonBackgroundColor: ['#ffffff'],
  buttonHoverBackgroundColor: ['#0056ba', '#1359bd', '#2b50e8', '#2a6ac1'],
};
/**
 * The defaults the widget had before the redesign (up to 5.4) and the new ones that
 * replace them (utils/globals.ts). Several projects still send an old default (e.g. a
 * themeColor saved by older dashboards): it is not a customization, so it is turned into
 * the new default, and the widget gets the whole new look, not the new layout with the
 * old colors. Hex, lower case.
 */
const LEGACY_DEFAULT_COLORS: Array<{ keys: string[]; old: string; current: string }> = [
  { keys: ['themeColor', 'bubbleSentBackground', 'buttonTextColor', 'buttonHoverBackgroundColor'], old: '#2a6ac1', current: '#0056BA' },
  // the first accent of the redesign (never released): a project saved with it gets the current one
  { keys: ['themeColor', 'bubbleSentBackground', 'buttonTextColor', 'buttonHoverBackgroundColor'], old: '#2b50e8', current: '#0056BA' },
  // the accent of the v1 redesign (5.5.0-rc only): the v2 one
  { keys: ['themeColor', 'bubbleSentBackground', 'buttonTextColor', 'buttonHoverBackgroundColor'], old: '#1359bd', current: '#0056BA' },
  { keys: ['bubbleReceivedBackground'], old: '#f5f5f5', current: '#F4F6FA' },
  { keys: ['bubbleReceivedTextColor'], old: '#06132b', current: '#292929' },
  { keys: ['bubbleReceivedTextColor'], old: '#1a2234', current: '#292929' },
];

/**
 * Replaces the old default colors left in the settings with the new ones. Called once,
 * after every settings source and before the gradients are built (GlobalSettingsService).
 * Only plain, opaque colors: a gradient or a transparent variant was chosen on purpose.
 */
export function replaceLegacyDefaultColors(g: Globals): void {
  LEGACY_DEFAULT_COLORS.forEach(({ keys, old, current }) => {
    keys.forEach((key) => {
      const value = g[key];
      if (typeof value !== 'string' || /gradient/i.test(value)) { return; }
      const alpha = value.match(/rgba\s*\([^)]*,\s*([\d.]+)\s*\)/i);
      if (alpha && parseFloat(alpha[1]) < 1) { return; }
      if (normalizeColorToHex(value) === old) {
        g[key] = convertColorToRGBA(current, 100);
      }
    });
  });
}

/** Text and icons on a light customer color (v2 specs: "testo quasi nero"). */
export const ON_LIGHT_ACCENT = '#0E1525';

/**
 * A CSS color (#rgb, #rrggbb, #rrggbbaa, rgb(), rgba()) as opaque r, g, b composited on white:
 * a color with alpha looks lighter than its code, so it is measured as it appears.
 * null if it cannot be read (a color name, a gradient, a CSS variable).
 */
export function opaqueOnWhite(color: string): [number, number, number] | null {
  if (typeof color !== 'string') { return null; }
  const text = color.trim();
  let r: number, g: number, b: number, a = 1;
  const hex = text.match(/^#([0-9a-f]{3,8})$/i);
  const rgb = text.match(/^rgba?\s*\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+%?))?\s*\)$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) { h = h.split('').map((c) => c + c).join(''); }
    if (h.length !== 6 && h.length !== 8) { return null; }
    [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    if (h.length === 8) { a = parseInt(h.slice(6, 8), 16) / 255; }
  } else if (rgb) {
    [r, g, b] = [rgb[1], rgb[2], rgb[3]].map(Number);
    if (rgb[4] !== undefined) {
      a = rgb[4].endsWith('%') ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
    }
  } else {
    return null;
  }
  if ([r, g, b, a].some((v) => isNaN(v))) { return null; }
  a = Math.min(1, Math.max(0, a));
  const mix = (c: number) => Math.round(Math.min(255, Math.max(0, c)) * a + 255 * (1 - a));
  return [mix(r), mix(g), mix(b)];
}

/** Relative luminance (WCAG) of an opaque r, g, b. */
export function relativeLuminanceRgb([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * The foreground on the customer's color (v2 specs, "La luminosità decide il primo piano"): white on a
 * dark color, almost black on a light one (luminance over 0.4, measured composited on white).
 * null if the color cannot be read: the CSS default (white) applies.
 */
export function foregroundOnAccent(color: string): string | null {
  const rgb = opaqueOnWhite(color);
  if (!rgb) { return null; }
  return relativeLuminanceRgb(rgb) > 0.4 ? ON_LIGHT_ACCENT : '#FFFFFF';
}

/**
 * The customer's color used on white, for links and filled controls (v2 specs): made opaque, and
 * darkened by 50% when its luminance is over 0.2, else a pastel gives unreadable text.
 * null if the color cannot be read: the CSS default (the accent itself) applies.
 */
export function accentOnWhite(color: string): string | null {
  const rgb = opaqueOnWhite(color);
  if (!rgb) { return null; }
  const [r, g, b] = relativeLuminanceRgb(rgb) > 0.2 ? rgb.map((c) => Math.round(c * 0.5)) : rgb;
  return '#' + [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('');
}

const DEFAULT_THEME_COLOR_OPACITY = 100;
const DEFAULT_FONT_SIZE = '1.4em';
/** g.buttonFontSize of utils/globals.ts: left as it is, the buttons follow the message size (--td-button-font-size) */
const DEFAULT_BUTTON_FONT_SIZE = '15px';

/** Which of the customer's settings differ from the defaults. */
export interface ThemeCustomization {
  /** themeColor, themeForegroundColor or themeColorOpacity: headers in the theme colors */
  theme: boolean;
  /** bubbleSentBackground (or themeColor, which sets it): the user bubble in that color instead of the light tint */
  sentBubble: boolean;
  /** bubbleReceivedBackground: the AI answer is shown in a bubble of that color */
  aiBubble: boolean;
  /** bubbleReceivedTextColor (or the background, which sets it): the AI answer takes that text color */
  aiText: boolean;
  /** fontSize: the AI answer uses it as it is, instead of the 14px of the design */
  fontSize: boolean;
  /** buttonFontSize: the reply buttons use it as it is, instead of 1px under the message text */
  buttonFontSize: boolean;
  /** button colors, or the theme / sent color that sets them: the quick replies keep those colors (v2) */
  buttons: boolean;
}

/** Root classes, one per customization (see sass/_variables.scss). */
const CUSTOMIZATION_CLASSES: Record<'theme' | 'sentBubble' | 'aiBubble' | 'aiText' | 'buttons', string> = {
  theme: 'td-custom-theme',
  sentBubble: 'td-custom-sent-bubble',
  aiBubble: 'td-custom-ai-bubble',
  aiText: 'td-custom-ai-text',
  buttons: 'td-custom-buttons',
};

/**
 * Writes the widget's design tokens (--td-*, see sass/_variables.scss) from the
 * customer's settings, in one place.
 *
 * Tokens go in a :root rule of their own <style> in the head (the widget runs in
 * its own iframe), so the tokens derived in CSS with color-mix() (hover, soft
 * background, shadows, focus ring) follow the customer's colors too. The rule
 * comes after the widget's stylesheet and before the customer's one (cssSource):
 * it beats the defaults, and a customer's theme file beats it, with no !important.
 *
 * Components consume the tokens; they never write them.
 *
 * A setting left at its default gives the new look; a customized one keeps the
 * colors the widget had before (headers in the theme color, received bubble for
 * the AI answer): customization() decides, the root classes apply it.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {

  /** id of the <style> with the tokens */
  static readonly STYLE_ID = 'td-theme-tokens';
  /** id of the customer's stylesheet, added by GlobalSettingsService from cssSource */
  static readonly CUSTOMER_CSS_ID = 'tiledesk-widget-css-override';

  constructor(@Inject(DOCUMENT) private document: Document) {}

  /**
   * Resolves every token from the current settings and writes it: --td-* in the
   * tokens <style>, the legacy variables on the widget's host element, where
   * they were written before (app.component.scss redefines one on :host).
   */
  apply(g: Globals, host: HTMLElement): void {
    const root = this.document.documentElement;
    const custom = this.customization(g);
    this.writeTokens(this.resolveTokens(g, custom));
    this.write(host, this.resolveLegacy(g));
    (Object.keys(CUSTOMIZATION_CLASSES) as Array<keyof typeof CUSTOMIZATION_CLASSES>).forEach((key) => {
      root.classList.toggle(CUSTOMIZATION_CLASSES[key], custom[key]);
    });
  }

  /** Which settings the customer changed, from any source (dashboard, tiledeskSettings, attributes, URL). */
  customization(g: Globals): ThemeCustomization {
    const aiBubble = this.isCustomColor('bubbleReceivedBackground', g.bubbleReceivedBackground);
    const theme = this.isCustomColor('themeColor', g.themeColor)
      || this.isCustomColor('themeForegroundColor', g.themeForegroundColor)
      || this.isCustomOpacity(g.themeColorOpacity);
    const sentBubble = this.isCustomColor('bubbleSentBackground', g.bubbleSentBackground);
    return {
      theme,
      sentBubble,
      aiBubble,
      aiText: aiBubble || this.isCustomColor('bubbleReceivedTextColor', g.bubbleReceivedTextColor),
      fontSize: !!g.fontSize && String(g.fontSize).trim() !== DEFAULT_FONT_SIZE,
      buttonFontSize: !!g.buttonFontSize && String(g.buttonFontSize).trim() !== DEFAULT_BUTTON_FONT_SIZE,
      // themeColor sets the button text and hover colors, bubbleSentBackground the derived ones
      // (GlobalSettingsService.setButtonColors): a customized one keeps the buttons as they were
      buttons: theme || sentBubble
        || this.isCustomColor('buttonBackgroundColor', g.buttonBackgroundColor)
        || this.isCustomColor('buttonHoverBackgroundColor', g.buttonHoverBackgroundColor),
    };
  }

  /**
   * Reads a token's current value from the document root (e.g. '--td-text'), for the
   * few sub-components that need a real color in JS (canvas, color math). Empty if unset.
   */
  readToken(name: string): string {
    const view = this.document.defaultView;
    if (!view) { return ''; }
    return view.getComputedStyle(this.document.documentElement).getPropertyValue(name).trim();
  }

  /**
   * Writes the tokens as one :root rule in their own <style>, placed before the
   * customer's stylesheet if it is already there (else at the end of the head:
   * the customer's one is always appended after it). A null value is left out,
   * so the default of sass/_variables.scss applies.
   */
  private writeTokens(values: Record<string, string | null>): void {
    const head = this.document.head;
    if (!head) { return; }
    let style = this.document.getElementById(ThemeService.STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
      style = this.document.createElement('style');
      style.id = ThemeService.STYLE_ID;
    }
    const declarations = Object.keys(values)
      .filter((name) => this.isSafeValue(values[name]))
      .map((name) => `  ${name}: ${values[name]};`);
    style.textContent = `:root {\n${declarations.join('\n')}\n}`;

    const customerCss = this.document.getElementById(ThemeService.CUSTOMER_CSS_ID);
    if (customerCss && customerCss.parentNode === head) {
      head.insertBefore(style, customerCss);
    } else if (style.parentNode !== head) {
      head.appendChild(style);
    }
  }

  /**
   * The values come from the settings, also from the page URL (tiledesk_*): written
   * as CSS text they must not close the declaration or the rule (no ; { } < > \ or
   * comments, quotes in pairs). An unsafe value is left out: the default applies.
   */
  private isSafeValue(value: string | null | undefined): boolean {
    if (value === null || value === undefined) { return false; }
    const text = String(value).trim();
    if (text === '' || /[;{}<>\\\n\r]/.test(text) || text.includes('/*')) { return false; }
    const singles = (text.match(/'/g) || []).length;
    const doubles = (text.match(/"/g) || []).length;
    return singles % 2 === 0 && doubles % 2 === 0;
  }

  private write(el: HTMLElement, values: Record<string, string | null>): void {
    if (!el) { return; }
    Object.keys(values).forEach((name) => {
      const value = values[name];
      if (value === null || value === undefined || value === '') {
        el.style.removeProperty(name);
      } else {
        el.style.setProperty(name, value);
      }
    });
  }

  /** Token name -> value. null removes the override, so the CSS default applies. */
  resolveTokens(g: Globals, custom: ThemeCustomization = this.customization(g)): Record<string, string | null> {
    // foreground on the accent: the customer's when set (themeForegroundColor), else from the luminance
    // of the accent, so a light customer color gets dark text and buttons (v2)
    const customForeground = this.isCustomColor('themeForegroundColor', g.themeForegroundColor);
    const onAccent = customForeground ? g.themeForegroundColor : (foregroundOnAccent(g.themeColor) ?? g.themeForegroundColor);
    const accentInk = accentOnWhite(g.themeColor);
    const lightAccent = onAccent === ON_LIGHT_ACCENT;
    return {
      '--td-accent': g.themeColor,
      '--td-on-accent': onAccent,
      // links and filled controls on white
      '--td-accent-ink': accentInk,
      // button on an accent area: white with accent text on a dark color, dark with white text on a light one
      '--td-on-accent-button-text': lightAccent ? '#FFFFFF' : accentInk,
      '--td-bubble-sent-bg': g.bubbleSentBackground,
      '--td-bubble-sent-text': g.bubbleSentTextColor,
      '--td-bubble-received-bg': g.bubbleReceivedBackground,
      '--td-bubble-received-text': g.bubbleReceivedTextColor,
      '--td-font-body': g.fontFamily,
      // the header gradients of before, used only with td-custom-theme
      '--td-brand-gradient': g.colorGradient,
      '--td-brand-gradient-180': g.colorGradient180,
      // AI answer font size: the customer's one, else the design's (conversation-content.scss)
      '--td-ai-font-size': custom.fontSize ? g.fontSize : null,
    };
  }

  /** Legacy variables, still read by the existing components. */
  resolveLegacy(g: Globals): Record<string, string | null> {
    return {
      '--button-in-msg-background-color': g.bubbleSentBackground,
      // only the customer's size: the default follows the message text (sass/_variables.scss)
      '--button-in-msg-font-size': this.customization(g).buttonFontSize ? g.buttonFontSize : null,
      '--button-in-msg-font-family': g.fontFamily,
      '--chat-header-height': g.hideHeaderConversation ? '0px' : null,
      '--chat-conversation-header-height': g.hideHeaderConversation ? '0px' : null,
      '--font-size-bubble-message': g.fontSize,
      '--font-family-bubble-message': g.fontFamily,
    };
  }

  private isCustomColor(key: keyof typeof NOT_CUSTOMIZED_COLORS, value: string): boolean {
    if (value === null || value === undefined || String(value).trim() === '') {
      return false;
    }
    const hex = normalizeColorToHex(String(value));
    // a value that cannot be read as a color (e.g. a color name) was set on purpose
    return !hex || !NOT_CUSTOMIZED_COLORS[key].includes(hex);
  }

  private isCustomOpacity(value: number | string): boolean {
    if (value === null || value === undefined || String(value).trim() === '') {
      return false;
    }
    const opacity = Number(value);
    return !isNaN(opacity) && opacity !== DEFAULT_THEME_COLOR_OPACITY;
  }
}
