import type { VoicePhase } from 'src/app/providers/voice/voice.service';
import { translatedLabel } from './utils';

/** A voice label without the trailing dots of the older texts ("In ascolto..." becomes "In ascolto"). */
export function voiceLabel(map: Map<string, string> | undefined, key: string, fallback: string): string {
  return translatedLabel(map, key, fallback).replace(/\s*(\.{3}|…)\s*$/, '');
}

/** The last seconds before the session ends for lack of messages (voiceIdleTimeout): "Ending in 9 s". */
export function voiceIdleText(map: Map<string, string> | undefined, seconds: number): string {
  return translatedLabel(map, 'VOICE_IDLE_ENDING', 'Ending in {{seconds}} s').replace(/\{\{\s*seconds\s*\}\}/g, String(seconds));
}

/** The state line of the v2 voice layouts (compact and immersive). */
export function voiceStatusText(
  map: Map<string, string> | undefined,
  state: { connecting: boolean; phase: VoicePhase; muted: boolean; idleSecondsLeft?: number | null },
): string {
  if (state.connecting) {
    return translatedLabel(map, 'VOICE_CONNECTING', 'Connecting...');
  }
  if (state.idleSecondsLeft && state.phase === 'listening') {
    return voiceIdleText(map, state.idleSecondsLeft);
  }
  if (state.phase === 'speaking') {
    return voiceLabel(map, 'VOICE_SPEAKING', 'Speaking');
  }
  if (state.phase === 'thinking') {
    return voiceLabel(map, 'VOICE_PROCESSING', 'Processing');
  }
  if (state.muted) {
    return voiceLabel(map, 'VOICE_MUTED', 'Microphone muted');
  }
  return voiceLabel(map, 'VOICE_LISTENING', 'Listening');
}
