import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AppConfigService } from 'src/app/providers/app-config.service';
import { Globals } from 'src/app/utils/globals';
import { AppStorageService } from '../abstract/app-storage.service';
import { LoggerService } from '../abstract/logger.service';
import { LoggerInstance } from '../logger/loggerInstance';
import { SKIP_VISITOR_AUTH } from './visitor-auth.context';

/** Storage keys of a visitor-token session (prefixed by LocalSessionStorage with widget_sv5_<projectid>_). */
export const VISITOR_CREDENTIAL_KEY = 'visitorCredential';
export const VISITOR_ID_KEY = 'visitorId';

/** Renew this long before expiry, and renew first when a token is asked for inside this window. */
export const VISITOR_RENEW_MARGIN_MS = 60 * 1000;
/** Backoff after 429 / 503 / network errors on renew: 2, 4, 8, 16, then 30 s for every further try. */
export const VISITOR_BACKOFF_SECONDS = [2, 4, 8, 16, 30];
/**
 * 409 while storage still holds the credential just sent: another tab's rotation may not have been
 * stored yet. Wait this long and re-read storage before backing off (identity-service README contract).
 */
export const VISITOR_409_REREAD_MS = 1000;

export type VisitorKind = 'anonymous' | 'customer';

export interface VisitorSession {
  visitorId: string;
  projectId: string;
  bearer: string;
  expiresAt: number;
  kind: VisitorKind;
}

/** The session is over and cannot be recovered here (credential refused and no way to start again). */
export class VisitorSessionEnded extends Error {
  readonly code = 'visitor_session_ended';
  constructor(message = 'visitor session ended') {
    super(message);
    this.name = 'VisitorSessionEnded';
    Object.setPrototypeOf(this, VisitorSessionEnded.prototype);
  }
}

/** The visitor endpoints cannot hand out a token right now (unreachable, 429/503, or a server in legacy mode). */
export class VisitorUnavailable extends Error {
  readonly code = 'visitor_unavailable';
  constructor(message = 'visitor token unavailable') {
    super(message);
    this.name = 'VisitorUnavailable';
    Object.setPrototypeOf(this, VisitorUnavailable.prototype);
  }
}

interface VisitorTokenResponse {
  success?: boolean;
  visitorId?: string;
  token?: string;
  expiresIn?: number;
  visitorCredential?: string;
  projectId?: string;
}

/**
 * Visitor session on Keycloak visitor tokens (authMode dual / keycloak only).
 *
 * - The access token ("Bearer …") lives in memory only.
 * - The rotating visitor credential and the visitor id are the only things stored, in the
 *   widget's per-project storage; with persistence `none` the credential stays in memory.
 *   The credential of every 200 is stored before the token is handed out.
 * - The customer JWT of an exchange is kept in memory (never stored) for a re-exchange after a 401.
 *
 * Never log tokens, credentials or customer JWTs: log statuses only.
 */
@Injectable({ providedIn: 'root' })
export class VisitorSessionService {

  private projectId: string | null = null;
  private session: VisitorSession | null = null;
  private kind: VisitorKind = 'anonymous';
  private customerJwt: string | null = null;
  /** Credential kept in memory when persistence is `none` (or storage does not keep what we write). */
  private memCredential: string | null = null;
  private memVisitorId: string | null = null;
  private storageBroken = false;

  private renewTimer: any = null;
  private retryTimer: any = null;
  private backoffStep = 0;
  private inflight: Promise<string> | null = null;
  /** Callers waiting for the next scheduled backoff attempt (token() with no token at all). */
  private waiting: { promise: Promise<string>; resolve: (b: string) => void; reject: (e: any) => void } | null = null;
  /** Bumped by end() and exchange(): responses of an older generation are ignored. */
  private generation = 0;
  private listeners = new Set<(bearer: string | null) => void>();
  /**
   * Set when a renew was refused for good (400 / 403 / 404 …): no timer is left, and token() must not
   * turn every API call into another renew. Cleared by a successful response, end(), exchange().
   */
  private renewRefused = false;
  /** Raw JWTs of the last few visitor tokens of this page (for isOwnToken). */
  private issued: string[] = [];

  constructor(
    private http: HttpClient,
    private appConfig: AppConfigService,
    private appStorage: AppStorageService,
    private g: Globals,
  ) { }

  // ---------- public API ---------- //

  /** Renew with the stored credential if there is one, else issue a new anonymous visitor. */
  async start(projectId: string): Promise<VisitorSession> {
    this.useProject(projectId);
    // the server names customer visitors c-<base32>; anonymous ids are UUIDs
    this.kind = this.customerJwt || isCustomerVisitorId(this.readVisitorId()) ? 'customer' : 'anonymous';
    if (this.inflight) {
      await this.inflight;
    } else {
      const gen = this.generation;
      // no credential but a customer JWT in memory (e.g. a failed exchange, or storage cleared):
      // exchange it again, never issue an anonymous visitor labelled customer
      await this.exclusive(() => this.readCredential()
        ? this.renewFlow(gen)
        : (this.customerJwt ? this.doExchange(gen) : this.issue(gen)));
    }
    return this.snapshot();
  }

  /** Exchange a customer JWT for a visitor token. The JWT stays in memory for a re-exchange after a 401. */
  async exchange(projectId: string, customerJwt: string): Promise<VisitorSession> {
    this.useProject(projectId);
    // drop the previous visitor first (token and stored credential): a failed exchange must never
    // fall back to renewing another visitor's credential, and token() must not hand out the old token
    const hadToken = !!this.session;
    this.generation++;
    this.session = null;
    this.clearTimers();
    this.inflight = null;
    this.backoffStep = 0;
    this.renewRefused = false;
    this.clearCredential();
    if (hadToken) {
      this.notify(null);
    }
    this.customerJwt = customerJwt;
    this.kind = 'customer';
    const gen = this.generation;
    await this.exclusive(() => this.doExchange(gen));
    return this.snapshot();
  }

  /** The current "Bearer …" token, renewed first when it is within 60 s of expiry. */
  async token(): Promise<string> {
    const s = this.session;
    if (s && s.expiresAt - Date.now() > VISITOR_RENEW_MARGIN_MS) {
      return s.bearer;
    }
    if (!this.inflight && !s && this.retryTimer) {
      // no token at all and a retry is scheduled: wait for that attempt instead of firing another
      return this.nextAttempt();
    }
    if (!this.inflight && s && this.retryTimer) {
      // backing off: no extra request, keep the current token until it expires
      if (s.expiresAt > Date.now()) {
        return s.bearer;
      }
      throw new VisitorUnavailable('visitor token expired while the server is unavailable');
    }
    if (!this.inflight && !this.projectId) {
      throw new VisitorSessionEnded('no visitor session');
    }
    if (!this.inflight && s && this.renewRefused) {
      // the last renew was refused for good: keep the current token until it expires, no renew per call
      if (s.expiresAt > Date.now()) {
        return s.bearer;
      }
      throw new VisitorUnavailable('visitor token expired and its renewal was refused');
    }
    try {
      return await this.renewNow();
    } catch (e) {
      const cur = this.session;
      if (e instanceof VisitorUnavailable && cur && cur.expiresAt > Date.now()) {
        return cur.bearer;
      }
      throw e;
    }
  }

  /** The current "Bearer …" token, or null when there is none or it has expired. */
  tokenSync(): string | null {
    const s = this.session;
    return s && s.expiresAt > Date.now() ? s.bearer : null;
  }

  /**
   * true when an Authorization value carries a visitor token this page received (the current one or
   * one of the last few), with or without its scheme. The interceptor strips such values from
   * requests to other hosts. Memory only.
   */
  isOwnToken(value: string): boolean {
    const raw = rawToken(value);
    return !!raw && this.issued.includes(raw);
  }

  /** A copy of the live session (visitor id, kind, …), or null when there is none. */
  current(): VisitorSession | null {
    return this.session ? { ...this.session } : null;
  }

  /** Called with every new token, and with null when the session ends. Returns an unsubscribe function. */
  onToken(cb: (bearer: string | null) => void): () => void {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  }

  /** true while a backoff retry is scheduled (a transient failure; token() waits for that attempt). */
  isRetryScheduled(): boolean {
    return !!this.retryTimer;
  }

  /**
   * Settles with the scheduled backoff attempt: its new token, or its error (VisitorUnavailable when it
   * failed transiently again and the next attempt is scheduled; VisitorSessionEnded when end(),
   * exchange() or a project switch took over). Rejects at once when no retry is scheduled.
   */
  waitForRetry(): Promise<string> {
    if (!this.retryTimer) {
      return Promise.reject(new VisitorUnavailable('no retry scheduled'));
    }
    return this.nextAttempt();
  }

  /** Renew now (single-flight: concurrent callers share one request). */
  renewNow(): Promise<string> {
    if (this.inflight) {
      return this.inflight;
    }
    if (!this.projectId) {
      return Promise.reject(new VisitorSessionEnded('no visitor session'));
    }
    const gen = this.generation;
    return this.exclusive(() => this.renewFlow(gen));
  }

  /** Clears timers, memory, and the stored visitorCredential and visitorId. */
  end(): void {
    const hadToken = !!this.session;
    this.generation++;
    this.session = null;
    this.clearTimers();
    this.inflight = null;
    this.backoffStep = 0;
    this.renewRefused = false;
    this.customerJwt = null;
    this.kind = 'anonymous';
    this.clearCredential();
    this.projectId = null;
    if (hadToken) {
      this.notify(null);
    }
  }

  // ---------- flows ---------- //

  private exclusive(fn: () => Promise<void>): Promise<string> {
    const p: Promise<string> = fn()
      .then(() => {
        if (!this.session) {
          throw new VisitorSessionEnded();
        }
        return this.session.bearer;
      })
      .finally(() => {
        if (this.inflight === p) {
          this.inflight = null;
        }
      });
    this.inflight = p;
    return p;
  }

  /** backoffOnTransient: after a 401 (or a lost credential) a 429 / 503 / network error is retried with backoff. */
  private async issue(gen: number, backoffOnTransient = false): Promise<void> {
    let res: VisitorTokenResponse;
    try {
      res = await this.post('auth/visitor', { id_project: this.projectId });
    } catch (e) {
      this.checkGeneration(gen);
      const status = statusOf(e);
      this.log('warn', '[VisitorSession] issue failed, status', status);
      if (backoffOnTransient && isTransient(status)) {
        this.scheduleBackoff();
      }
      throw new VisitorUnavailable();
    }
    this.apply(res, gen);
  }

  private async doExchange(gen: number): Promise<void> {
    let res: VisitorTokenResponse;
    try {
      res = await this.post('auth/visitor/exchange', { token: this.customerJwt, id_project: this.projectId });
    } catch (e) {
      this.checkGeneration(gen);
      const status = statusOf(e);
      this.log('warn', '[VisitorSession] exchange failed, status', status);
      if (status === 400 || status === 401 || status === 403) {
        // the customer JWT is refused: the customer visitor is signed out
        this.end();
        throw new VisitorSessionEnded('customer token refused');
      }
      throw new VisitorUnavailable();
    }
    this.apply(res, gen);
  }

  private async renewFlow(gen: number): Promise<void> {
    const credential = this.readCredential();
    if (!credential) {
      // storage cleared (or never written): same as a credential the server no longer knows
      return this.recoverEndedSession(gen);
    }
    let res: VisitorTokenResponse;
    try {
      res = await this.post('auth/visitor/renew', { visitorCredential: credential });
    } catch (e) {
      this.checkGeneration(gen);
      const status = statusOf(e);
      if (status !== 409) {
        return this.onRenewFailure(status, gen);
      }
      // 409: this credential was rotated moments ago, most likely by another tab that stored
      // the successor. Retry once with what storage holds now, never the in-memory old value.
      this.log('debug', '[VisitorSession] renew 409, retrying with the stored credential');
      let stored = this.readCredential();
      if (stored === credential) {
        // the other tab's answer may not be stored yet: wait briefly and re-read. Still the same
        // credential → the answer was lost; back off with it (identity-service README contract),
        // never replay it at once
        await delay(VISITOR_409_REREAD_MS);
        this.checkGeneration(gen);
        stored = this.readCredential();
        if (stored === credential) {
          return this.onRenewFailure(503, gen);
        }
      }
      if (!stored) {
        return this.recoverEndedSession(gen);
      }
      try {
        res = await this.post('auth/visitor/renew', { visitorCredential: stored });
      } catch (e2) {
        this.checkGeneration(gen);
        const status2 = statusOf(e2);
        // a second 409 is treated as transient: back off with the stored credential
        return this.onRenewFailure(status2 === 409 ? 503 : status2, gen);
      }
    }
    this.apply(res, gen);
  }

  private async onRenewFailure(status: number, gen: number): Promise<void> {
    this.log('warn', '[VisitorSession] renew failed, status', status);
    if (status === 401) {
      return this.recoverEndedSession(gen);
    }
    if (isTransient(status)) {
      this.scheduleBackoff();
      throw new VisitorUnavailable();
    }
    // 400 / 403 / 404 (a server in legacy mode) / other 4xx: no retry loop, no new visitor,
    // and token() keeps the current token without renewing on every call
    this.renewRefused = true;
    throw new VisitorUnavailable();
  }

  /** The credential is no longer valid (401 or gone from storage). */
  private async recoverEndedSession(gen: number): Promise<void> {
    if (this.kind === 'customer') {
      if (this.customerJwt) {
        return this.doExchange(gen);
      }
      this.end();
      throw new VisitorSessionEnded();
    }
    // anonymous visitor: start a new one
    this.clearCredential();
    const hadToken = !!this.session;
    this.session = null;
    try {
      await this.issue(gen, true);
    } catch (e) {
      if (hadToken && gen === this.generation) {
        this.notify(null);
      }
      throw e;
    }
  }

  private apply(res: VisitorTokenResponse, gen: number): void {
    this.checkGeneration(gen);
    const expiresIn = Number(res && res.expiresIn);
    if (!res || typeof res.token !== 'string' || !res.token
      || typeof res.visitorCredential !== 'string' || !res.visitorCredential
      || !(expiresIn > 0)) {
      this.log('error', '[VisitorSession] unusable response from the visitor endpoint');
      throw new VisitorUnavailable('unusable visitor response');
    }
    const visitorId = res.visitorId || this.readVisitorId() || '';
    // store the rotated credential before the token is used
    this.writeCredential(res.visitorCredential, visitorId);
    const now = Date.now();
    this.session = {
      visitorId,
      projectId: this.projectId as string,
      bearer: res.token,
      expiresAt: now + expiresIn * 1000,
      kind: this.kind,
    };
    this.backoffStep = 0;
    this.renewRefused = false;
    this.remember(res.token);
    this.clearTimers();
    this.scheduleRenew(expiresIn);
    this.notify(res.token);
  }

  // ---------- timers ---------- //

  private scheduleRenew(expiresInSeconds: number): void {
    let delay = expiresInSeconds * 1000 - VISITOR_RENEW_MARGIN_MS;
    // very short tokens: never a renew loop, renew at half-life at the earliest
    delay = Math.max(delay, expiresInSeconds * 500);
    this.renewTimer = setTimeout(() => {
      this.renewTimer = null;
      this.renewNow().catch(() => { /* backoff or end already handled */ });
    }, delay);
  }

  private scheduleBackoff(): void {
    if (this.renewTimer) {
      clearTimeout(this.renewTimer);
      this.renewTimer = null;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
    }
    const idx = Math.min(this.backoffStep, VISITOR_BACKOFF_SECONDS.length - 1);
    this.backoffStep++;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      const waiting = this.waiting;
      this.waiting = null;
      this.renewNow().then(
        bearer => { if (waiting) { waiting.resolve(bearer); } },
        err => { if (waiting) { waiting.reject(err); } /* next backoff already scheduled */ },
      );
    }, VISITOR_BACKOFF_SECONDS[idx] * 1000);
  }

  private nextAttempt(): Promise<string> {
    if (!this.waiting) {
      let resolve: (b: string) => void;
      let reject: (e: any) => void;
      const promise = new Promise<string>((res, rej) => { resolve = res; reject = rej; });
      this.waiting = { promise, resolve: resolve!, reject: reject! };
    }
    return this.waiting.promise;
  }

  private clearTimers(): void {
    if (this.renewTimer) {
      clearTimeout(this.renewTimer);
      this.renewTimer = null;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.waiting) {
      const waiting = this.waiting;
      this.waiting = null;
      if (this.session) {
        waiting.resolve(this.session.bearer);
      } else {
        waiting.reject(new VisitorSessionEnded('visitor session replaced'));
      }
    }
  }

  // ---------- storage ---------- //

  private memoryOnly(): boolean {
    const p = this.g ? this.g.persistence : undefined;
    return this.storageBroken || (typeof p === 'string' && p.toLowerCase() === 'none');
  }

  private readCredential(): string | null {
    if (this.memoryOnly()) {
      return this.memCredential;
    }
    const v = this.appStorage.getItem(VISITOR_CREDENTIAL_KEY);
    return typeof v === 'string' && v ? v : null;
  }

  private readVisitorId(): string | null {
    if (this.memoryOnly()) {
      return this.memVisitorId;
    }
    const v = this.appStorage.getItem(VISITOR_ID_KEY);
    return typeof v === 'string' && v ? v : null;
  }

  private writeCredential(credential: string, visitorId: string): void {
    this.memCredential = credential;
    this.memVisitorId = visitorId;
    if (this.memoryOnly()) {
      return;
    }
    let kept = false;
    let before: any = null;
    try {
      before = this.appStorage.getItem(VISITOR_CREDENTIAL_KEY);
      // visitorId first, credential last: a credential another tab writes in between always lands after
      // its own visitorId, so the pair left in storage stays consistent
      this.appStorage.setItem(VISITOR_ID_KEY, visitorId);
      this.appStorage.setItem(VISITOR_CREDENTIAL_KEY, credential);
      kept = this.appStorage.getItem(VISITOR_CREDENTIAL_KEY) === credential;
    } catch (e) {
      // quota exceeded, storage blocked, …: the server already rotated, so never lose the new credential
      kept = false;
    }
    if (!kept) {
      // storage unavailable (blocked third-party storage, …): keep the credential in memory for this page
      this.log('warn', '[VisitorSession] storage did not keep the visitor credential, using memory');
      this.storageBroken = true;
      // never leave the previous (now rotated) credential behind: a later page load would present it
      // and get a theft verdict that revokes this visitor
      this.removeOwnStoredCredential([before, credential]);
      return;
    }
    // stored: the in-memory copy must never be used instead of storage (another tab may rotate it)
    this.memCredential = null;
    this.memVisitorId = null;
  }

  /**
   * Best effort: removes the stored credential and visitorId when the stored credential is one of ours
   * (the one this page held before, or the one it just tried to write); a newer one another tab wrote
   * meanwhile is left alone.
   */
  private removeOwnStoredCredential(ours: any[]): void {
    try {
      const stored = this.appStorage.getItem(VISITOR_CREDENTIAL_KEY);
      if (stored !== null && stored !== undefined && ours.indexOf(stored) === -1) {
        return;
      }
    } catch (e) {
      // unreadable: try to remove anyway
    }
    for (const key of [VISITOR_CREDENTIAL_KEY, VISITOR_ID_KEY]) {
      try {
        this.appStorage.removeItem(key);
      } catch (e) {
        // storage fully unavailable: nothing stored can be read back either
      }
    }
  }

  private clearCredential(): void {
    const memoryOnly = this.memoryOnly();
    this.memCredential = null;
    this.memVisitorId = null;
    if (!memoryOnly) {
      this.appStorage.removeItem(VISITOR_CREDENTIAL_KEY);
      this.appStorage.removeItem(VISITOR_ID_KEY);
    }
  }

  // ---------- helpers ---------- //

  private useProject(projectId: string): void {
    if (this.projectId && this.projectId !== projectId) {
      // another project: drop the in-memory session (stored keys are per project)
      this.generation++;
      this.session = null;
      this.clearTimers();
      this.inflight = null;
      this.customerJwt = null;
      this.memCredential = null;
      this.memVisitorId = null;
      this.backoffStep = 0;
      this.renewRefused = false;
    }
    this.projectId = projectId;
  }

  private remember(bearer: string): void {
    const raw = rawToken(bearer);
    if (raw && !this.issued.includes(raw)) {
      this.issued.push(raw);
      if (this.issued.length > 10) {
        this.issued.shift();
      }
    }
  }

  private snapshot(): VisitorSession {
    if (!this.session) {
      throw new VisitorSessionEnded();
    }
    return { ...this.session };
  }

  private checkGeneration(gen: number): void {
    if (gen !== this.generation) {
      throw new VisitorSessionEnded('visitor session replaced');
    }
  }

  private post(path: string, body: any): Promise<VisitorTokenResponse> {
    const cfg = this.appConfig.getConfig() || {};
    const url = (cfg.apiUrl || '') + path;
    return firstValueFrom(this.http.post<VisitorTokenResponse>(url, body, {
      context: new HttpContext().set(SKIP_VISITOR_AUTH, true),
    }));
  }

  private notify(bearer: string | null): void {
    this.listeners.forEach(cb => {
      try {
        cb(bearer);
      } catch (e) {
        this.log('error', '[VisitorSession] onToken listener failed');
      }
    });
  }

  private log(level: 'debug' | 'warn' | 'error', ...args: any[]): void {
    const logger: LoggerService = LoggerInstance.getInstance();
    if (logger) {
      logger[level](...args);
    }
  }
}

/**
 * A VisitorSessionEnded that only means "another flow (exchange, end, project switch) took over while
 * this call was waiting": retryable, not a refusal.
 */
export function isVisitorSessionReplaced(e: any): boolean {
  return !!e && e.code === 'visitor_session_ended' && typeof e.message === 'string' && e.message.includes('replaced');
}

/** A VisitorSessionEnded that means the session is over (credential or customer JWT refused). */
export function isVisitorSessionOver(e: any): boolean {
  return !!e && e.code === 'visitor_session_ended' && !isVisitorSessionReplaced(e);
}

/** Customer visitors (exchanged JWT) have ids `c-<base32>`; anonymous visitors have UUIDs. */
export function isCustomerVisitorId(visitorId: string | null | undefined): boolean {
  return typeof visitorId === 'string' && visitorId.startsWith('c-');
}

/** The token part of an Authorization value ("Bearer x", "JWT x" or "x"). */
function rawToken(value: string): string {
  return typeof value === 'string' ? value.trim().replace(/^(Bearer|JWT)\s+/i, '').trim() : '';
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function statusOf(e: any): number {
  return e instanceof HttpErrorResponse ? e.status : 0;
}

function isTransient(status: number): boolean {
  return status === 0 || status === 429 || status >= 500;
}
