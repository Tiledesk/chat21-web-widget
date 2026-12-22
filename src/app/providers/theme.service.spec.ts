import { TestBed } from '@angular/core/testing';

import { ThemeService, replaceLegacyDefaultColors, opaqueOnWhite, foregroundOnAccent, accentOnWhite, ON_LIGHT_ACCENT } from './theme.service';
import { Globals } from '../utils/globals';

describe('ThemeService', () => {
  let service: ThemeService;
  let host: HTMLElement;
  const root = document.documentElement;

  function settings(overrides: Partial<Globals> = {}): Globals {
    return {
      themeColor: 'rgba(19,89,189,1)',
      themeForegroundColor: 'rgba(255,255,255,1)',
      bubbleSentBackground: 'rgba(19,89,189,1)',
      bubbleSentTextColor: 'rgba(255,255,255,1)',
      bubbleReceivedBackground: 'rgba(244,246,250,1)',
      bubbleReceivedTextColor: 'rgba(26,34,52,1)',
      fontFamily: "'Inter', sans-serif",
      fontSize: '1.4em',
      buttonFontSize: '15px',
      hideHeaderConversation: false,
      closeChatInConversation: false,
      ...overrides,
    } as Globals;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ThemeService);
    host = document.createElement('div');
  });

  /** A token's value on the root, as the components see it. */
  function token(name: string): string {
    return getComputedStyle(root).getPropertyValue(name).trim();
  }

  afterEach(() => {
    document.getElementById(ThemeService.STYLE_ID)?.remove();
    document.getElementById(ThemeService.CUSTOMER_CSS_ID)?.remove();
    root.classList.remove('td-custom-theme', 'td-custom-sent-bubble', 'td-custom-ai-bubble', 'td-custom-ai-text', 'td-custom-buttons');
  });

  it('writes the --td-* tokens for the document root', () => {
    service.apply(settings({ themeColor: 'rgba(200,0,0,1)' }), host);
    expect(token('--td-accent')).toBe('rgba(200,0,0,1)');
    expect(token('--td-font-body')).toBe("'Inter', sans-serif");
    expect(host.style.getPropertyValue('--td-accent')).toBe('');
  });

  it('writes the legacy variables on the host element', () => {
    service.apply(settings({ hideHeaderConversation: true }), host);
    expect(host.style.getPropertyValue('--chat-header-height')).toBe('0px');
    expect(host.style.getPropertyValue('--chat-conversation-header-height')).toBe('0px');
    expect(host.style.getPropertyValue('--font-size-bubble-message')).toBe('1.4em');
  });

  it('removes an override when the setting is empty, so the CSS default applies', () => {
    service.apply(settings({ hideHeaderConversation: true }), host);
    service.apply(settings({ hideHeaderConversation: false, themeColor: '' }), host);
    expect(host.style.getPropertyValue('--chat-header-height')).toBe('');
    expect(host.style.getPropertyValue('--chat-conversation-header-height')).toBe('');
    expect(token('--td-accent')).toBe('');
  });

  describe('customer customization', () => {

    it('treats the defaults, new and old, as not customized: new look', () => {
      expect(service.customization(settings())).toEqual({ theme: false, sentBubble: false, aiBubble: false, aiText: false, fontSize: false, buttonFontSize: false, buttons: false });
      // the defaults before the redesign, as the dashboard and old pages still send them
      const old = settings({
        themeColor: '#2a6ac1', themeForegroundColor: '#FFFFFF', themeColorOpacity: 100,
        bubbleSentBackground: 'linear-gradient( 135grad, rgba(42,106,193,1), rgba(42,106,193,0.8))',
        bubbleReceivedBackground: 'rgb(245, 245, 245)', bubbleReceivedTextColor: '#06132b',
      } as Partial<Globals>);
      expect(service.customization(old)).toEqual({ theme: false, sentBubble: false, aiBubble: false, aiText: false, fontSize: false, buttonFontSize: false, buttons: false });

      service.apply(settings(), host);
      expect(root.classList.contains('td-custom-theme')).toBeFalse();
      expect(root.classList.contains('td-custom-sent-bubble')).toBeFalse();
      expect(root.classList.contains('td-custom-ai-bubble')).toBeFalse();
      expect(root.classList.contains('td-custom-ai-text')).toBeFalse();
      expect(token('--td-ai-font-size')).toBe('');
    });

    it('keeps the theme colors in the headers when themeColor, foreground or opacity are customized', () => {
      expect(service.customization(settings({ themeColor: 'rgba(232,93,43,1)' })).theme).toBeTrue();
      expect(service.customization(settings({ themeForegroundColor: '#000000' })).theme).toBeTrue();
      expect(service.customization(settings({ themeColorOpacity: 0 } as Partial<Globals>)).theme).toBeTrue();

      service.apply(settings({
        themeColor: 'rgba(232,93,43,1)',
        colorGradient: 'linear-gradient(rgba(232,93,43,1), rgba(232,93,43,1))',
        colorGradient180: 'linear-gradient( 180grad, rgba(232,93,43,1), rgba(232,93,43,1))',
      } as Partial<Globals>), host);
      expect(root.classList.contains('td-custom-theme')).toBeTrue();
      expect(token('--td-brand-gradient-180')).toContain('232,93,43');
      // white on the dark orange, from its luminance (v2): the same white as the default foreground
      expect(token('--td-on-accent')).toBe('#FFFFFF');

      // back to the default: the class goes away
      service.apply(settings(), host);
      expect(root.classList.contains('td-custom-theme')).toBeFalse();
    });

    it('shows the user message in the sent color only when bubbleSentBackground is customized', () => {
      // the default, plain or as the gradient Globals builds from it: light tint
      expect(service.customization(settings({ bubbleSentBackground: 'rgba(19,89,189,1)' })).sentBubble).toBeFalse();
      expect(service.customization(settings({
        bubbleSentBackground: 'linear-gradient( 135grad, rgba(19,89,189,1), rgba(19,89,189,0.8))',
      })).sentBubble).toBeFalse();

      service.apply(settings({ bubbleSentBackground: 'linear-gradient( 135grad, rgba(232,93,43,1), rgba(232,93,43,0.8))' }), host);
      expect(root.classList.contains('td-custom-sent-bubble')).toBeTrue();

      service.apply(settings(), host);
      expect(root.classList.contains('td-custom-sent-bubble')).toBeFalse();
    });

    it('keeps the quick replies in the customer colors only when buttons, theme or sent color are customized', () => {
      // the defaults, v2 and v1: grey pills
      expect(service.customization(settings({
        buttonBackgroundColor: 'rgba(255,255,255,1)', buttonHoverBackgroundColor: 'rgba(0,86,186,1)',
      } as Partial<Globals>)).buttons).toBeFalse();
      expect(service.customization(settings({
        buttonBackgroundColor: 'rgba(255,255,255,1)', buttonHoverBackgroundColor: 'rgba(19,89,189,1)',
      } as Partial<Globals>)).buttons).toBeFalse();

      // each customization that sets the button colors keeps them as they were
      expect(service.customization(settings({ buttonBackgroundColor: 'rgba(255,238,204,1)' } as Partial<Globals>)).buttons).toBeTrue();
      expect(service.customization(settings({ buttonHoverBackgroundColor: 'rgba(232,93,43,1)' } as Partial<Globals>)).buttons).toBeTrue();
      expect(service.customization(settings({ themeColor: 'rgba(232,93,43,1)' })).buttons).toBeTrue();
      expect(service.customization(settings({ bubbleSentBackground: 'rgba(232,93,43,1)' })).buttons).toBeTrue();

      service.apply(settings({ buttonBackgroundColor: 'rgba(255,238,204,1)' } as Partial<Globals>), host);
      expect(root.classList.contains('td-custom-buttons')).toBeTrue();
      service.apply(settings(), host);
      expect(root.classList.contains('td-custom-buttons')).toBeFalse();
    });

    it('shows the AI answer in a bubble only when the received bubble color is customized', () => {
      service.apply(settings({ bubbleReceivedBackground: 'rgba(255,238,204,1)', bubbleReceivedTextColor: 'rgba(0,0,0,1)' }), host);
      expect(root.classList.contains('td-custom-ai-bubble')).toBeTrue();
      expect(root.classList.contains('td-custom-ai-text')).toBeTrue();

      // only the text color customized: no bubble, that text color
      service.apply(settings({ bubbleReceivedTextColor: 'rgba(0,0,0,1)' }), host);
      expect(root.classList.contains('td-custom-ai-bubble')).toBeFalse();
      expect(root.classList.contains('td-custom-ai-text')).toBeTrue();
    });

    it('uses the customer font size for the AI answer only when customized', () => {
      service.apply(settings({ fontSize: '12px' }), host);
      expect(token('--td-ai-font-size')).toBe('12px');
      service.apply(settings(), host);
      expect(token('--td-ai-font-size')).toBe('');
    });

    it('reply buttons: 1px under the message text by default, the customer size only when customized', () => {
      service.apply(settings(), host);
      expect(service.customization(settings()).buttonFontSize).toBeFalse();
      expect(host.style.getPropertyValue('--button-in-msg-font-size')).toBe('');
      service.apply(settings({ buttonFontSize: '18px' }), host);
      expect(service.customization(settings({ buttonFontSize: '18px' })).buttonFontSize).toBeTrue();
      expect(host.style.getPropertyValue('--button-in-msg-font-size')).toBe('18px');
    });

    it('reply buttons: the default token is the message size minus 1px (13px at 14px, 15px at 16px, 15px at 16px customized)', () => {
      const probe = document.createElement('div');
      probe.style.setProperty('--td-text-message', '14px');
      probe.style.setProperty('--font-size-bubble-message', '1.4em');
      const button = document.createElement('div');
      // the same declaration as sass/_variables.scss, inside a 10px context as in the widget
      button.style.setProperty('font-size', 'calc(var(--td-ai-font-size, max(var(--td-text-message), var(--font-size-bubble-message, 14px))) - 1px)');
      probe.style.fontSize = '10px';
      probe.appendChild(button);
      document.body.appendChild(probe);
      expect(getComputedStyle(button).fontSize).toBe('13px');
      probe.style.setProperty('--td-text-message', '16px');
      expect(getComputedStyle(button).fontSize).toBe('15px');
      probe.style.setProperty('--td-text-message', '14px');
      probe.style.setProperty('--td-ai-font-size', '16px');
      expect(getComputedStyle(button).fontSize).toBe('15px');
      probe.remove();
    });
  });

  describe('customer stylesheet (cssSource)', () => {

    function customerCss(css: string): HTMLStyleElement {
      // stands for the <link> GlobalSettingsService appends at the end of the head
      const el = document.createElement('style');
      el.id = ThemeService.CUSTOMER_CSS_ID;
      el.textContent = css;
      document.head.appendChild(el);
      return el;
    }

    it('writes the tokens in their own style, not on the root element', () => {
      service.apply(settings({ themeColor: 'rgba(200,0,0,1)' }), host);
      expect(root.style.getPropertyValue('--td-accent')).toBe('');
      expect(document.getElementById(ThemeService.STYLE_ID).textContent).toContain('--td-accent: rgba(200,0,0,1);');
    });

    it('lets the customer stylesheet win, whether it is loaded before or after the tokens', () => {
      // before: the tokens go in front of it
      customerCss(':root { --td-accent: #0a7d4f; }');
      service.apply(settings({ themeColor: 'rgba(200,0,0,1)' }), host);
      expect(token('--td-accent')).toBe('#0a7d4f');

      // after: appended at the end of the head, after the tokens
      document.getElementById(ThemeService.CUSTOMER_CSS_ID).remove();
      service.apply(settings({ themeColor: 'rgba(200,0,0,1)' }), host);
      expect(token('--td-accent')).toBe('rgba(200,0,0,1)');
      customerCss(':root { --td-accent: #0a7d4f; }');
      expect(token('--td-accent')).toBe('#0a7d4f');
      // a later apply (settings changed) keeps the order
      service.apply(settings({ themeColor: 'rgba(0,0,200,1)' }), host);
      expect(token('--td-accent')).toBe('#0a7d4f');
    });

    it('leaves out a value that would break out of the CSS rule', () => {
      service.apply(settings({ themeColor: 'red; } body { display: none' }), host);
      const css = document.getElementById(ThemeService.STYLE_ID).textContent;
      expect(css).not.toContain('display');
      expect(css).not.toContain('--td-accent');
      expect(css).toContain('--td-on-accent: rgba(255,255,255,1);');
    });
  });

  describe('replaceLegacyDefaultColors', () => {

    it('turns the old defaults, as projects still send them, into the new ones', () => {
      const g = {
        themeColor: '#2a6ac1', bubbleSentBackground: '#2A6AC1', buttonTextColor: '#2a6ac1',
        buttonHoverBackgroundColor: 'rgb(42, 106, 193)', bubbleReceivedBackground: 'rgba(245,245,245,1)',
        bubbleReceivedTextColor: '#06132b',
      } as unknown as Globals;
      replaceLegacyDefaultColors(g);
      expect(g.themeColor).toBe('rgba(0,86,186,1)');
      expect(g.bubbleSentBackground).toBe('rgba(0,86,186,1)');
      expect(g.buttonTextColor).toBe('rgba(0,86,186,1)');
      expect(g.buttonHoverBackgroundColor).toBe('rgba(0,86,186,1)');
      expect(g.bubbleReceivedBackground).toBe('rgba(244,246,250,1)');
      expect(g.bubbleReceivedTextColor).toBe('rgba(41,41,41,1)');
    });

    it('turns the v1 defaults (5.5.0-rc) into the v2 ones', () => {
      const g = {
        themeColor: 'rgba(19,89,189,1)', bubbleSentBackground: '#1359BD', buttonTextColor: '#1359bd',
        buttonHoverBackgroundColor: 'rgb(19, 89, 189)', bubbleReceivedTextColor: 'rgba(26,34,52,1)',
      } as unknown as Globals;
      replaceLegacyDefaultColors(g);
      expect(g.themeColor).toBe('rgba(0,86,186,1)');
      expect(g.bubbleSentBackground).toBe('rgba(0,86,186,1)');
      expect(g.buttonTextColor).toBe('rgba(0,86,186,1)');
      expect(g.buttonHoverBackgroundColor).toBe('rgba(0,86,186,1)');
      expect(g.bubbleReceivedTextColor).toBe('rgba(41,41,41,1)');
    });

    it('keeps every customized color, gradients and transparent variants as they are', () => {
      const g = {
        themeColor: '#E85D2B', bubbleSentBackground: 'linear-gradient(#2a6ac1, #2a6ac1)',
        buttonTextColor: 'rgba(42,106,193,0.5)', bubbleReceivedBackground: '#FFEECC',
      } as unknown as Globals;
      replaceLegacyDefaultColors(g);
      expect(g.themeColor).toBe('#E85D2B');
      expect(g.bubbleSentBackground).toBe('linear-gradient(#2a6ac1, #2a6ac1)');
      expect(g.buttonTextColor).toBe('rgba(42,106,193,0.5)');
      expect(g.bubbleReceivedBackground).toBe('#FFEECC');
    });
  });

  describe('luminance of the customer color (v2)', () => {

    it('reads a color as it appears on white, alpha included', () => {
      expect(opaqueOnWhite('#0056BA')).toEqual([0, 86, 186]);
      expect(opaqueOnWhite('#fff')).toEqual([255, 255, 255]);
      expect(opaqueOnWhite('rgba(0,0,0,0.5)')).toEqual([128, 128, 128]);
      expect(opaqueOnWhite('#00000080')).toEqual([127, 127, 127]);   // 0x80 = 128/255, a bit over half
      expect(opaqueOnWhite('red')).toBeNull();
      expect(opaqueOnWhite('linear-gradient(#000, #fff)')).toBeNull();
    });

    it('puts white on a dark color and almost black on a light one', () => {
      expect(foregroundOnAccent('#0056BA')).toBe('#FFFFFF');
      expect(foregroundOnAccent('rgba(232,93,43,1)')).toBe('#FFFFFF');
      expect(foregroundOnAccent('#FFD400')).toBe(ON_LIGHT_ACCENT);
      expect(foregroundOnAccent('#A7F3D0')).toBe(ON_LIGHT_ACCENT);
      // a dark blue at 20%: it appears light, so dark text
      expect(foregroundOnAccent('rgba(0,86,186,0.2)')).toBe(ON_LIGHT_ACCENT);
      expect(foregroundOnAccent('not a color')).toBeNull();
    });

    it('uses the color as it is on white when dark, halved when light', () => {
      expect(accentOnWhite('#0056BA')).toBe('#0056ba');
      expect(accentOnWhite('#FFD400')).toBe('#806a00');
      expect(accentOnWhite('nope')).toBeNull();
    });

    it('writes the foreground from the luminance, unless the customer set themeForegroundColor', () => {
      const tokenOf = (name: string) => {
        const css = document.getElementById(ThemeService.STYLE_ID).textContent;
        const m = css.match(new RegExp(name + ': ([^;]+);'));
        return m ? m[1] : null;
      };
      // default blue: white text, white button with blue text
      service.apply(settings({ themeColor: 'rgba(0,86,186,1)' }), host);
      expect(tokenOf('--td-on-accent')).toBe('#FFFFFF');
      expect(tokenOf('--td-accent-ink')).toBe('#0056ba');
      expect(tokenOf('--td-on-accent-button-text')).toBe('#0056ba');

      // light customer color, default foreground: dark text, dark button with white text
      service.apply(settings({ themeColor: '#FFD400' }), host);
      expect(tokenOf('--td-on-accent')).toBe(ON_LIGHT_ACCENT);
      expect(tokenOf('--td-accent-ink')).toBe('#806a00');
      expect(tokenOf('--td-on-accent-button-text')).toBe('#FFFFFF');

      // the customer's foreground wins
      service.apply(settings({ themeColor: '#FFD400', themeForegroundColor: 'rgba(200,0,0,1)' }), host);
      expect(tokenOf('--td-on-accent')).toBe('rgba(200,0,0,1)');
    });
  });
});
