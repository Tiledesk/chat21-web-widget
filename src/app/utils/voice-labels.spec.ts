import { voiceIdleText, voiceLabel, voiceStatusText } from './voice-labels';

describe('voice labels (v2 voice layouts)', () => {
  const it_ = new Map<string, string>([
    ['VOICE_CONNECTING', 'Connessione...'],
    ['VOICE_LISTENING', 'In ascolto...'],
    ['VOICE_PROCESSING', 'Elaborazione...'],
    ['VOICE_SPEAKING', 'Sto parlando'],
    ['VOICE_MUTED', 'Microfono disattivato'],
  ]);

  it('voiceLabel drops the trailing dots, falls back when the key is missing or untranslated', () => {
    expect(voiceLabel(it_, 'VOICE_LISTENING', 'Listening')).toBe('In ascolto');
    expect(voiceLabel(new Map([['VOICE_END', 'Termina…']]), 'VOICE_END', 'End')).toBe('Termina');
    expect(voiceLabel(new Map([['VOICE_END', 'VOICE_END']]), 'VOICE_END', 'End')).toBe('End');
    expect(voiceLabel(undefined, 'VOICE_END', 'End')).toBe('End');
  });

  it('voiceStatusText: connecting keeps its dots, then speaking, thinking, muted, listening', () => {
    expect(voiceStatusText(it_, { connecting: true, phase: 'listening', muted: false })).toBe('Connessione...');
    expect(voiceStatusText(it_, { connecting: false, phase: 'speaking', muted: true })).toBe('Sto parlando');
    expect(voiceStatusText(it_, { connecting: false, phase: 'thinking', muted: false })).toBe('Elaborazione');
    expect(voiceStatusText(it_, { connecting: false, phase: 'listening', muted: true })).toBe('Microfono disattivato');
    expect(voiceStatusText(it_, { connecting: false, phase: 'listening', muted: false })).toBe('In ascolto');
  });

  it('voiceIdleTimeout: the countdown while listening (muted too), not while connecting, thinking or speaking', () => {
    const map = new Map([...it_, ['VOICE_IDLE_ENDING', 'Termino tra {{seconds}} s']]);
    expect(voiceIdleText(map, 9)).toBe('Termino tra 9 s');
    expect(voiceIdleText(undefined, 3)).toBe('Ending in 3 s');
    expect(voiceStatusText(map, { connecting: false, phase: 'listening', muted: false, idleSecondsLeft: 7 })).toBe('Termino tra 7 s');
    expect(voiceStatusText(map, { connecting: false, phase: 'listening', muted: true, idleSecondsLeft: 7 })).toBe('Termino tra 7 s');
    expect(voiceStatusText(map, { connecting: true, phase: 'listening', muted: false, idleSecondsLeft: 7 })).toBe('Connessione...');
    expect(voiceStatusText(map, { connecting: false, phase: 'speaking', muted: false, idleSecondsLeft: 7 })).toBe('Sto parlando');
    expect(voiceStatusText(map, { connecting: false, phase: 'listening', muted: false, idleSecondsLeft: null })).toBe('In ascolto');
  });

  it('voiceStatusText without translations: English fallbacks', () => {
    expect(voiceStatusText(undefined, { connecting: false, phase: 'speaking', muted: false })).toBe('Speaking');
    expect(voiceStatusText(undefined, { connecting: false, phase: 'off', muted: false })).toBe('Listening');
  });
});
