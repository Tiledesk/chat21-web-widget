import { Injectable } from '@angular/core';

/** How long the first message of a new conversation waits for the voice session (the microphone prompt included) */
export const VOICE_AUTO_START_WAIT_MS = 15000;

/**
 * voiceAutoStart: the first message of a new single conversation (the new_conversation event, from which the
 * server creates the request and the bot answers with its welcome) waits until the composer has tried to open
 * the voice session, so the welcome finds it open and is spoken. Never longer than the given time.
 */
@Injectable({ providedIn: 'root' })
export class VoiceAutoStartService {
  private readonly settled = new Set<string>();
  private readonly waiting = new Map<string, Array<() => void>>();

  /** Resolves when {@link settle} is called for the conversation, or after timeoutMs, whichever comes first. */
  whenSettled(conversationId: string, timeoutMs = VOICE_AUTO_START_WAIT_MS): Promise<void> {
    if (!conversationId || this.settled.has(conversationId)) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) { return; }
        done = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(finish, Math.max(0, timeoutMs));
      const list = this.waiting.get(conversationId) || [];
      list.push(finish);
      this.waiting.set(conversationId, list);
    });
  }

  /** The composer has tried to open the voice session for the conversation (opened or not). */
  settle(conversationId: string): void {
    if (!conversationId) { return; }
    this.settled.add(conversationId);
    const list = this.waiting.get(conversationId) || [];
    this.waiting.delete(conversationId);
    list.forEach((finish) => finish());
  }
}
