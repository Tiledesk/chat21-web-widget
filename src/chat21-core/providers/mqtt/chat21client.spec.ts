import { Chat21Client } from '../../../assets/js/chat21client';

/** Fake values only: unsigned JWT-shaped strings with an exp claim. */
function fakeJwt(name: string, expSeconds: number): string {
  const b64url = (o: any) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return b64url({ alg: 'none' }) + '.' + b64url({ sub: name, exp: expSeconds }) + '.sig-' + name;
}

/** Fake values only: an unsigned JWT-shaped string with iat and exp claims (seconds). */
function fakeJwtIat(name: string, iatSeconds: number, expSeconds: number): string {
  const b64url = (o: any) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return b64url({ alg: 'none' }) + '.' + b64url({ sub: name, iat: iatSeconds, exp: expSeconds }) + '.sig-' + name;
}

/**
 * A fake mqtt.js client: records options and calls, emits the events the client listens to. end()
 * behaves like mqtt.js 4.2.6: its callback runs on the stream's close, so never when the stream is
 * already closed (after a drop); at once when an end is already in progress.
 */
class FakeMqtt {
  handlers: { [event: string]: Array<(...args: any[]) => void> } = {};
  connected = false;
  disconnecting = false;
  /** the current stream is closed (dropped, ended, or a failed connect) */
  streamClosed = false;
  passwordAtReconnect: string[] = [];
  subscribe: jasmine.Spy;
  unsubscribe: jasmine.Spy;
  publish: jasmine.Spy;
  end: jasmine.Spy;
  reconnect: jasmine.Spy;

  constructor(public endpoint: string, public options: any) {
    this.subscribe = jasmine.createSpy('subscribe').and.callFake((topic: string, opts?: any, cb?: any) => {
      if (typeof opts === 'function') { cb = opts; }
      this.emit('packetsend', { cmd: 'subscribe', topic });
      if (cb) { cb(null); }
    });
    this.unsubscribe = jasmine.createSpy('unsubscribe').and.callFake((topic: string, cb?: any) => { if (cb) { cb(null); } });
    this.publish = jasmine.createSpy('publish').and.callFake((topic: string, payload: string, opts: any, cb?: any) => {
      this.emit('packetsend', { cmd: 'publish', topic });
      if (cb) { cb(null); }
    });
    this.end = jasmine.createSpy('end').and.callFake((force?: any, cb?: any) => {
      if (typeof force === 'function') { cb = force; }
      if (this.disconnecting) {
        if (cb) { cb(); }
        return;
      }
      this.disconnecting = true;
      if (this.streamClosed) {
        return; // mqtt.js: stream.destroy() is a no-op, 'close' never fires again: no callback
      }
      this.connected = false;
      this.streamClosed = true;
      this.emit('close');
      if (cb) { cb(); }
    });
    this.reconnect = jasmine.createSpy('reconnect').and.callFake(() => {
      this.passwordAtReconnect.push(this.options.password);
      this.disconnecting = false;
      this.streamClosed = false; // a new stream, connecting
    });
  }

  on(event: string, fn: (...args: any[]) => void) {
    (this.handlers[event] = this.handlers[event] || []).push(fn);
    return this;
  }

  emit(event: string, ...args: any[]) {
    (this.handlers[event] || []).slice().forEach(fn => fn(...args));
  }

  /** CONNACK accepted */
  connack() {
    this.connected = true;
    this.streamClosed = false;
    this.emit('connect', {});
  }

  /** CONNACK refused with this return code (mqtt.js emits 'error' with error.code), then the stream closes */
  refuse(code: number) {
    this.emit('error', Object.assign(new Error('Connection refused'), { code }));
    this.drop();
  }

  /** the broker (or the network) closed the connection */
  drop() {
    this.connected = false;
    this.streamClosed = true;
    this.emit('close');
  }
}

async function flush() {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

describe('Chat21Client', () => {
  const T0 = Date.UTC(2026, 11, 18, 10, 0, 0);
  const ENDPOINT = 'ws://mqtt.test/mqws/ws';
  let realConnect: any;
  let fakes: FakeMqtt[];
  let client: any;

  function latest(): FakeMqtt {
    return fakes[fakes.length - 1];
  }

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(T0));
    fakes = [];
    realConnect = (Chat21Client as any).mqttConnect;
    (Chat21Client as any).mqttConnect = (endpoint: string, options: any) => {
      const f = new FakeMqtt(endpoint, options);
      fakes.push(f);
      return f;
    };
    client = new Chat21Client({ MQTTendpoint: ENDPOINT, APIendpoint: 'http://chat.test/api', appId: 'tilechat', log: true });
  });

  afterEach(() => {
    (Chat21Client as any).mqttConnect = realConnect;
    jasmine.clock().uninstall();
  });

  describe('without a token provider (legacy / dual)', () => {
    it('no provider: options unchanged (reconnectPeriod 1000, clean default)', () => {
      const cb = jasmine.createSpy('connected');
      client.connect('u-1', 'chat21-token-1', cb);
      const o = latest().options;
      expect(latest().endpoint).toBe(ENDPOINT);
      expect(o).toEqual({
        keepalive: 10,
        reconnectPeriod: 1000,
        will: {
          topic: 'apps/tilechat/users/u-1/presence/' + client.client_id,
          payload: '{"disconnected":true}',
          qos: 1,
          retain: false,
        },
        clientId: client.client_id,
        username: 'JWT',
        password: 'chat21-token-1',
        rejectUnauthorized: false,
      });
      expect('clean' in o).toBeFalse();
      latest().connack();
      expect(cb).toHaveBeenCalledTimes(1);
    });

    it('no provider: the inbox subscribe is today\'s (no options: QoS 0)', () => {
      client.connect('u-1', 'chat21-token-1', () => { });
      latest().connack();
      expect(latest().subscribe).toHaveBeenCalledOnceWith('apps/tilechat/users/u-1/#', jasmine.any(Function));
    });

    it('no provider: a repeated message, DUP flag or not, is handled every time (no dedupe)', () => {
      const added = jasmine.createSpy('added');
      client.onMessageAdded(added);
      client.connect('u-1', 'chat21-token-1', () => { });
      latest().connack();
      const topic = 'apps/tilechat/users/u-1/messages/support-group-1/clientadded';
      const payload = JSON.stringify({ message_id: 'm-1', text: 'hi' });
      latest().emit('message', topic, payload, { qos: 0, dup: false });
      latest().emit('message', topic, payload, { qos: 1, dup: true });
      expect(added).toHaveBeenCalledTimes(2);
    });

    it('no provider: a close is reported as today and nothing reconnects by itself (mqtt.js does)', async () => {
      const states: string[] = [];
      client.connect('u-1', 'chat21-token-1', () => { });
      latest().connack();
      client.onDisconnect((s: string) => states.push(s));
      latest().drop();
      jasmine.clock().tick(60000);
      await flush();
      expect(states).toEqual(['close']);
      expect(fakes.length).toBe(1);
      expect(latest().reconnect).not.toHaveBeenCalled();
    });
  });

  describe('token provider mode (keycloak)', () => {
    let provider: jasmine.Spy;
    let tokens: string[];
    let states: string[];
    let connectedCb: jasmine.Spy;

    function nextToken(): string {
      return tokens.shift();
    }

    function start(first = fakeJwt('t0', T0 / 1000 + 300)) {
      client.setTokenProvider(provider);
      client.connect('v-1', first, connectedCb);
      client.onDisconnect((s: string) => states.push(s));
      latest().connack();
    }

    beforeEach(() => {
      tokens = [];
      states = [];
      connectedCb = jasmine.createSpy('connected');
      provider = jasmine.createSpy('provider').and.callFake(() => Promise.resolve(nextToken()));
    });

    it('provider: reconnectPeriod 0, clean:false, stable clientId', () => {
      const clientId = client.client_id;
      start();
      const o = latest().options;
      expect(o.reconnectPeriod).toBe(0);
      expect(o.clean).toBe(false);
      expect(o.clientId).toBe(clientId);
      expect(o.username).toBe('JWT');
      expect(o.will.topic).toBe('apps/tilechat/users/v-1/presence/' + clientId);
      expect(connectedCb).toHaveBeenCalledTimes(1);
      // the same connection is reused across reconnects: same clientId, same persistent session
      tokens.push(fakeJwt('t1', T0 / 1000 + 600));
      latest().drop();
      jasmine.clock().tick(1000);
      expect(fakes.length).toBe(1);
      expect(latest().options.clientId).toBe(clientId);
    });

    it('close → provider called, reconnect with the new password, backoff 1,2,4… capped 30 s', async () => {
      start();
      const mq = latest();
      const expected = [1000, 2000, 4000, 8000, 16000, 30000, 30000];
      for (let i = 0; i < expected.length; i++) {
        tokens.push(fakeJwt('r' + i, T0 / 1000 + 900));
        mq.drop();
        jasmine.clock().tick(expected[i] - 1);
        await flush();
        expect(provider).toHaveBeenCalledTimes(i);
        jasmine.clock().tick(1);
        await flush();
        expect(provider).toHaveBeenCalledTimes(i + 1);
        expect(mq.reconnect).toHaveBeenCalledTimes(i + 1);
        expect(mq.passwordAtReconnect[i]).toBe(fakeJwt('r' + i, T0 / 1000 + 900));
        // no CONNACK: the next close counts as one more consecutive failure
      }
      expect(states).toEqual(['close']);
    });

    it('a provider failure counts as a failed attempt (backoff continues, no reconnect with a stale token)', async () => {
      start();
      const mq = latest();
      provider.and.returnValue(Promise.reject(Object.assign(new Error('x'), { code: 'visitor_unavailable' })));
      mq.drop();
      jasmine.clock().tick(1000);
      await flush();
      expect(mq.reconnect).not.toHaveBeenCalled();
      jasmine.clock().tick(1999);
      await flush();
      expect(provider).toHaveBeenCalledTimes(1);
      jasmine.clock().tick(1);
      await flush();
      expect(provider).toHaveBeenCalledTimes(2);
    });

    it('provider: the inbox is subscribed at QoS 1, on the first connect and on every reconnect', async () => {
      start();
      const mq = latest();
      expect(mq.subscribe.calls.allArgs()).toEqual([['apps/tilechat/users/v-1/#', { qos: 1 }, jasmine.any(Function)]]);
      tokens.push(fakeJwt('a', T0 / 1000 + 900));
      mq.drop();
      jasmine.clock().tick(1000);
      await flush();
      mq.connack();
      expect(mq.subscribe).toHaveBeenCalledTimes(2);
      expect(mq.subscribe.calls.mostRecent().args.slice(0, 2)).toEqual(['apps/tilechat/users/v-1/#', { qos: 1 }]);
    });

    describe('provider: a redelivered message (QoS 1, DUP flag) is handled once', () => {
      const topic = 'apps/tilechat/users/v-1/messages/support-group-1/clientadded';
      const payload = JSON.stringify({ message_id: 'm-1', text: 'hi', timestamp: 1 });
      let added: jasmine.Spy;
      let inConversation: jasmine.Spy;
      let conversationAdded: jasmine.Spy;

      beforeEach(() => {
        added = jasmine.createSpy('added');
        inConversation = jasmine.createSpy('inConversation');
        conversationAdded = jasmine.createSpy('conversationAdded');
        client.onMessageAdded(added);
        client.onMessageAddedInConversation('support-group-1', inConversation);
        client.onConversationAdded(conversationAdded);
        start();
      });

      it('a DUP copy of a message already handled (old connection, then the next one) is dropped', async () => {
        const mq = latest();
        mq.emit('message', topic, payload, { qos: 1, dup: false });
        // the planned refresh: the PUBACK never reached the broker, which redelivers on the next connection
        tokens.push(fakeJwt('a', T0 / 1000 + 900));
        mq.drop();
        jasmine.clock().tick(1000);
        await flush();
        mq.connack();
        mq.emit('message', topic, payload, { qos: 1, dup: true });
        expect(added).toHaveBeenCalledTimes(1);
        expect(inConversation).toHaveBeenCalledTimes(1);
        expect(conversationAdded).toHaveBeenCalledTimes(1);
      });

      it('a DUP message never handled before (the old connection never processed it) is handled', () => {
        latest().emit('message', topic, payload, { qos: 1, dup: true });
        expect(added).toHaveBeenCalledTimes(1);
        expect(inConversation).toHaveBeenCalledTimes(1);
      });

      it('the same content again without DUP is a new delivery: handled', () => {
        latest().emit('message', topic, payload, { qos: 1, dup: false });
        latest().emit('message', topic, payload, { qos: 1, dup: false });
        expect(added).toHaveBeenCalledTimes(2);
      });

      it('another topic or payload is never a redelivery', () => {
        latest().emit('message', topic, payload, { qos: 1, dup: false });
        latest().emit('message', topic.replace('support-group-1', 'support-group-2'), payload, { qos: 1, dup: true });
        latest().emit('message', topic, JSON.stringify({ message_id: 'm-2', text: 'hi', timestamp: 2 }), { qos: 1, dup: true });
        expect(added).toHaveBeenCalledTimes(3);
      });

      it('remembers the last 256 messages only (bounded)', () => {
        const mq = latest();
        const p = (i: number) => JSON.stringify({ message_id: 'm-' + i });
        for (let i = 0; i < 257; i++) {
          mq.emit('message', topic, p(i), { qos: 1, dup: false });
        }
        expect(added).toHaveBeenCalledTimes(257);
        mq.emit('message', topic, p(0), { qos: 1, dup: true });   // forgotten: handled again
        mq.emit('message', topic, p(256), { qos: 1, dup: true }); // remembered: dropped
        expect(added).toHaveBeenCalledTimes(258);
      });

      it('a new connect (identity switch) forgets what was handled', () => {
        latest().emit('message', topic, payload, { qos: 1, dup: false });
        client.connect('v-1', fakeJwt('t9', T0 / 1000 + 300), connectedCb);
        latest().connack();
        latest().emit('message', topic, payload, { qos: 1, dup: true });
        expect(added).toHaveBeenCalledTimes(2);
      });
    });

    it('connect resets backoff and re-subscribes', async () => {
      start();
      const mq = latest();
      expect(mq.subscribe).toHaveBeenCalledOnceWith('apps/tilechat/users/v-1/#', { qos: 1 }, jasmine.any(Function));
      // two failed attempts: the next wait would be 4 s
      for (const wait of [1000, 2000]) {
        tokens.push(fakeJwt('a', T0 / 1000 + 900));
        mq.drop();
        jasmine.clock().tick(wait);
        await flush();
      }
      mq.connack();
      expect(mq.subscribe).toHaveBeenCalledTimes(2);
      expect(mq.subscribe.calls.mostRecent().args[0]).toBe('apps/tilechat/users/v-1/#');
      // the unplanned drop was reported, and the reconnect re-runs the connected callback (as today)
      expect(states).toEqual(['close']);
      expect(connectedCb).toHaveBeenCalledTimes(2);
      // back to 1 s (a later close, not a scope refusal)
      jasmine.clock().tick(5000);
      tokens.push(fakeJwt('b', T0 / 1000 + 900));
      mq.drop();
      jasmine.clock().tick(1000);
      await flush();
      expect(mq.reconnect).toHaveBeenCalledTimes(3);
    });

    it('planned refresh at exp-30s: end(false) (DISCONNECT, no will) then reconnect with the new token, clean:false', async () => {
      start(fakeJwt('t0', T0 / 1000 + 120));
      const mq = latest();
      const fresh = fakeJwt('t1', T0 / 1000 + 420);
      tokens.push(fresh);
      jasmine.clock().tick(90000 - 1);
      await flush();
      expect(provider).not.toHaveBeenCalled();
      jasmine.clock().tick(1);
      await flush();
      expect(provider).toHaveBeenCalledTimes(1);
      expect(mq.end).toHaveBeenCalledTimes(1);
      expect(mq.end.calls.mostRecent().args[0]).toBe(false);
      expect(mq.reconnect).toHaveBeenCalledTimes(1);
      expect(mq.passwordAtReconnect).toEqual([fresh]);
      expect(mq.options.clean).toBe(false);
      expect(client.jwt).toBe(fresh);
      // the DISCONNECT close is ours: not reported, nothing else scheduled
      jasmine.clock().tick(60000);
      await flush();
      expect(provider).toHaveBeenCalledTimes(1);
      expect(states).toEqual([]);
      mq.connack();
      expect(connectedCb).toHaveBeenCalledTimes(1);
      expect(mq.subscribe).toHaveBeenCalledTimes(2);
      // the next refresh is planned from the new token's exp
      jasmine.clock().tick(300000 - 60000 - 1);
      await flush();
      expect(provider).toHaveBeenCalledTimes(1);
      tokens.push(fakeJwt('t2', T0 / 1000 + 900));
      jasmine.clock().tick(1);
      await flush();
      expect(provider).toHaveBeenCalledTimes(2);
    });

    it('planned refresh: the provider has no newer token → no disconnect (the close at exp reconnects)', async () => {
      const t0 = fakeJwt('t0', T0 / 1000 + 120);
      start(t0);
      const mq = latest();
      tokens.push(t0);
      jasmine.clock().tick(90000);
      await flush();
      expect(provider).toHaveBeenCalledTimes(1);
      expect(mq.end).not.toHaveBeenCalled();
    });

    describe('planned refresh timing: the token\'s own lifetime, not the browser clock alone; at least 5 s', () => {
      let issued = 0;
      let calledAt: number[] = [];

      /** A fresh token (or one `ageS` old) from an issuer whose clock is `browserAheadMs` behind the browser's. */
      function issuerToken(browserAheadMs: number, lifetimeS = 300, ageS = 0): string {
        const iat = Math.floor((Date.now() - browserAheadMs) / 1000) - ageS;
        issued++;
        return fakeJwtIat('k' + issued, iat, iat + lifetimeS);
      }

      /** the provider hands out such tokens, and records when it was asked */
      function issuing(browserAheadMs: number, lifetimeS = 300, ageS = 0) {
        calledAt = [];
        provider.and.callFake(() => {
          calledAt.push(Date.now());
          return Promise.resolve(issuerToken(browserAheadMs, lifetimeS, ageS));
        });
      }

      /** runs for `ms` in 1 s steps; the broker accepts every reconnect */
      async function run(ms: number) {
        for (let t = 0; t < ms; t += 1000) {
          jasmine.clock().tick(1000);
          await flush();
          const mq = latest();
          if (!mq.connected && !mq.disconnecting && mq.reconnect.calls.count() > 0) {
            mq.connack();
          }
        }
      }

      [280, 600].forEach((aheadS) => {
        it(`a browser clock ${aheadS} s fast: no refresh loop, one refresh per token lifetime`, async () => {
          issuing(aheadS * 1000);
          start(issuerToken(aheadS * 1000));
          await run(20 * 60 * 1000);
          // the first token alone cannot tell a fast clock from an old token: refreshed after 5 s (the minimum);
          // from the next token on, every 270 s (300 s lifetime - 30 s)
          expect(calledAt[0] - T0).toBe(5000);
          expect(calledAt.length).toBe(5);
          for (let i = 1; i < calledAt.length; i++) {
            expect(calledAt[i] - calledAt[i - 1]).toBe(270000);
          }
          expect(states).toEqual([]);
        });
      });

      it('a browser clock 10 min slow: the planned refresh still comes at exp - 30 s, before the broker closes at exp', async () => {
        issuing(-600000);
        start(issuerToken(-600000));
        jasmine.clock().tick(270000 - 1);
        await flush();
        expect(provider).not.toHaveBeenCalled();
        jasmine.clock().tick(1);
        await flush();
        expect(provider).toHaveBeenCalledTimes(1);
        expect(latest().end.calls.mostRecent().args[0]).toBe(false);
        expect(latest().reconnect).toHaveBeenCalledTimes(1);
        latest().connack();
        await run(600000);
        expect(calledAt.map(t => t - T0)).toEqual([270000, 540000, 810000]);
      });

      it('a token with a tiny lifetime: the planned refresh waits at least 5 s, never a tight loop', async () => {
        issuing(0, 10);
        start(issuerToken(0, 10));
        jasmine.clock().tick(4999);
        await flush();
        expect(provider).not.toHaveBeenCalled();
        jasmine.clock().tick(1);
        await flush();
        expect(provider).toHaveBeenCalledTimes(1);
        latest().connack();
        jasmine.clock().tick(4999);
        await flush();
        expect(provider).toHaveBeenCalledTimes(1);
        jasmine.clock().tick(1);
        await flush();
        expect(provider).toHaveBeenCalledTimes(2);
      });

      it('a correct clock and a token received already old: refresh at its exp - 30 s, as before', async () => {
        start(issuerToken(0, 300, 200)); // 100 s left
        issuing(0);
        jasmine.clock().tick(70000 - 1);
        await flush();
        expect(provider).not.toHaveBeenCalled();
        jasmine.clock().tick(1);
        await flush();
        expect(provider).toHaveBeenCalledTimes(1);
      });

      it('a correct clock and tokens handed out 30 s after issue (a session that renews early): every refresh at exp - 30 s', async () => {
        issuing(0, 300, 30);
        start(issuerToken(0, 300, 30));
        await run(600000);
        expect(calledAt.map(t => t - T0)).toEqual([240000, 480000]);
      });
    });

    describe('planned refresh: a DISCONNECT that never completes', () => {
      let mq: FakeMqtt;
      let completeEnd: () => void;
      let destroy: jasmine.Spy;

      beforeEach(() => {
        start(fakeJwt('t0', T0 / 1000 + 120));
        mq = latest();
        completeEnd = null;
        mq.end.and.callFake((force?: any, cb?: any) => {
          if (typeof force === 'function') { cb = force; }
          if (mq.disconnecting) {
            if (cb) { cb(); }
            return;
          }
          mq.disconnecting = true;
          // the DISCONNECT goes to a half-dead socket: no close and no callback until the stream is destroyed
          completeEnd = () => { mq.connected = false; mq.streamClosed = true; mq.emit('close'); if (cb) { cb(); } };
        });
        destroy = jasmine.createSpy('destroy').and.callFake(() => completeEnd());
        (mq as any).stream = { destroy };
        tokens.push(fakeJwt('t1', T0 / 1000 + 420));
      });

      it('after 2 s the socket is closed and the client reconnects with the new token, once', async () => {
        jasmine.clock().tick(90000);
        await flush();
        expect(mq.end).toHaveBeenCalledTimes(1);
        jasmine.clock().tick(1999);
        await flush();
        expect(destroy).not.toHaveBeenCalled();
        expect(mq.reconnect).not.toHaveBeenCalled();
        jasmine.clock().tick(1);
        await flush();
        expect(destroy).toHaveBeenCalledTimes(1);
        expect(mq.reconnect).toHaveBeenCalledTimes(1);
        expect(mq.passwordAtReconnect).toEqual([fakeJwt('t1', T0 / 1000 + 420)]);
        mq.connack();
        jasmine.clock().tick(60000);
        await flush();
        expect(mq.reconnect).toHaveBeenCalledTimes(1);
        expect(provider).toHaveBeenCalledTimes(1);
        expect(states).toEqual([]); // the close of our own DISCONNECT is never reported
      });

      it('a DISCONNECT that completes in time: the fallback never fires', async () => {
        jasmine.clock().tick(90000);
        await flush();
        jasmine.clock().tick(1000);
        completeEnd();
        await flush();
        expect(mq.reconnect).toHaveBeenCalledTimes(1);
        mq.connack();
        jasmine.clock().tick(5000);
        await flush();
        expect(destroy).not.toHaveBeenCalled();
        expect(mq.reconnect).toHaveBeenCalledTimes(1);
      });

      it('close() while the DISCONNECT hangs: the fallback never reconnects', async () => {
        jasmine.clock().tick(90000);
        await flush();
        client.close();
        jasmine.clock().tick(5000);
        await flush();
        expect(mq.reconnect).not.toHaveBeenCalled();
      });
    });

    it('3 closes within 2 s of a subscribe/publish → stop, callback \'refused\'', async () => {
      start();
      const mq = latest();
      // the first connect subscribed: the broker closes at once (scope refusal)
      mq.drop();
      for (let i = 0; i < 2; i++) {
        tokens.push(fakeJwt('s' + i, T0 / 1000 + 900));
        jasmine.clock().tick(1000);
        await flush();
        mq.connack(); // re-subscribes
        mq.drop();
      }
      expect(states).toEqual(['close', 'close', 'refused']);
      jasmine.clock().tick(120000);
      await flush();
      expect(provider).toHaveBeenCalledTimes(2);
      expect(mq.reconnect).toHaveBeenCalledTimes(2);
    });

    it('a close long after the last subscribe/publish resets the refusal count', async () => {
      start();
      const mq = latest();
      mq.drop(); // refusal 1
      tokens.push(fakeJwt('a', T0 / 1000 + 900));
      jasmine.clock().tick(1000);
      await flush();
      mq.connack();
      mq.drop(); // refusal 2
      tokens.push(fakeJwt('b', T0 / 1000 + 900));
      jasmine.clock().tick(1000);
      await flush();
      mq.connack();
      jasmine.clock().tick(2001);
      mq.drop(); // not a refusal
      tokens.push(fakeJwt('c', T0 / 1000 + 900));
      jasmine.clock().tick(1000);
      await flush();
      mq.connack();
      mq.drop(); // refusal 1 again
      expect(states).not.toContain('refused');
    });

    it('close() cancels the pending reconnect and the refresh timer', async () => {
      start(fakeJwt('t0', T0 / 1000 + 120));
      const mq = latest();
      const closed = jasmine.createSpy('closed');
      client.close(closed);
      expect(closed).toHaveBeenCalledTimes(1);
      jasmine.clock().tick(600000);
      await flush();
      expect(provider).not.toHaveBeenCalled();
      expect(mq.reconnect).not.toHaveBeenCalled();
    });

    it('close() during a pending reconnect: ends without waiting for an unsubscribe ack, nothing reconnects', async () => {
      start();
      const mq = latest();
      mq.drop();
      const closed = jasmine.createSpy('closed');
      client.close(closed);
      expect(mq.unsubscribe).not.toHaveBeenCalled();
      expect(mq.end).toHaveBeenCalled();
      expect(closed).toHaveBeenCalledTimes(1);
      jasmine.clock().tick(600000);
      await flush();
      expect(provider).not.toHaveBeenCalled();
    });

    it('close() during the planned refresh (DISCONNECT not complete yet): no reconnect afterwards', async () => {
      start(fakeJwt('t0', T0 / 1000 + 120));
      const mq = latest();
      let endDone: () => void;
      mq.end.and.callFake((force?: any, cb?: any) => {
        if (typeof force === 'function') { cb = force; }
        if (!endDone) { endDone = cb; mq.connected = false; mq.emit('close'); return; } // the refresh's DISCONNECT, still ending
        if (cb) { cb(); }
      });
      tokens.push(fakeJwt('t1', T0 / 1000 + 420));
      jasmine.clock().tick(90000);
      await flush();
      expect(mq.end).toHaveBeenCalledTimes(1);
      client.close();
      endDone();
      await flush();
      expect(mq.reconnect).not.toHaveBeenCalled();
    });

    it('close() while the provider promise is pending: the late token never reconnects', async () => {
      start();
      const mq = latest();
      let resolveToken: (t: string) => void;
      provider.and.callFake(() => new Promise<string>(r => { resolveToken = r; }));
      mq.drop();
      jasmine.clock().tick(1000);
      await flush();
      expect(provider).toHaveBeenCalledTimes(1);
      client.close();
      resolveToken(fakeJwt('late', T0 / 1000 + 900));
      await flush();
      expect(mq.reconnect).not.toHaveBeenCalled();
      expect(client.jwt).not.toBe(fakeJwt('late', T0 / 1000 + 900));
    });

    it('identity switch: a pending provider promise of the previous identity never reconnects; new clientId', async () => {
      start();
      const first = latest();
      const firstClientId = client.client_id;
      let resolveOld: (t: string) => void;
      provider.and.callFake(() => new Promise<string>(r => { resolveOld = r; }));
      first.drop();
      jasmine.clock().tick(1000);
      await flush();
      // switch: close, then connect as the new visitor with its own provider
      client.close();
      const providerB = jasmine.createSpy('providerB').and.returnValue(Promise.resolve(fakeJwt('b1', T0 / 1000 + 900)));
      client.setTokenProvider(providerB);
      client.connect('v-2', fakeJwt('b0', T0 / 1000 + 900), connectedCb);
      const second = latest();
      expect(second).not.toBe(first);
      expect(client.client_id).not.toBe(firstClientId);
      expect(second.options.clientId).toBe(client.client_id);
      resolveOld(fakeJwt('old', T0 / 1000 + 900));
      await flush();
      expect(first.reconnect).not.toHaveBeenCalled();
      expect(second.reconnect).not.toHaveBeenCalled();
      expect(client.user_id).toBe('v-2');
      second.connack();
      expect(second.subscribe).toHaveBeenCalledOnceWith('apps/tilechat/users/v-2/#', { qos: 1 }, jasmine.any(Function));
    });

    describe('close() always calls back exactly once and never reconnects', () => {
      async function expectClosedOnce(mq: FakeMqtt, closed: jasmine.Spy) {
        expect(closed).toHaveBeenCalledTimes(1);
        jasmine.clock().tick(600000);
        await flush();
        expect(closed).toHaveBeenCalledTimes(1);
        expect(client.topic_inbox).toBeNull();
      }

      it('after a drop, with the reconnect timer pending', async () => {
        start();
        const mq = latest();
        mq.drop();
        const closed = jasmine.createSpy('closed');
        client.close(closed);
        await expectClosedOnce(mq, closed);
        expect(provider).not.toHaveBeenCalled();
        expect(mq.reconnect).not.toHaveBeenCalled();
      });

      it('after a drop, with the provider promise pending', async () => {
        start();
        const mq = latest();
        let resolveToken: (t: string) => void;
        provider.and.callFake(() => new Promise<string>(r => { resolveToken = r; }));
        mq.drop();
        jasmine.clock().tick(1000);
        await flush();
        const closed = jasmine.createSpy('closed');
        client.close(closed);
        resolveToken(fakeJwt('late', T0 / 1000 + 900));
        await expectClosedOnce(mq, closed);
        expect(mq.reconnect).not.toHaveBeenCalled();
      });

      it('after the first connect failed (never online)', async () => {
        client.setTokenProvider(provider);
        client.connect('v-1', fakeJwt('t0', T0 / 1000 + 300), connectedCb);
        const mq = latest();
        mq.drop();
        const closed = jasmine.createSpy('closed');
        client.close(closed);
        await expectClosedOnce(mq, closed);
        expect(provider).not.toHaveBeenCalled();
        expect(connectedCb).not.toHaveBeenCalled();
      });

      it('a drop between UNSUBSCRIBE and its ack (the unsubscribe fails)', async () => {
        start();
        const mq = latest();
        mq.unsubscribe.and.callFake((topic: string, cb: any) => { mq.drop(); cb(new Error('Connection closed')); });
        const closed = jasmine.createSpy('closed');
        client.close(closed);
        await expectClosedOnce(mq, closed);
        expect(mq.reconnect).not.toHaveBeenCalled();
      });

      it('no UNSUBSCRIBE ack at all: the bounded wait ends it', async () => {
        start();
        const mq = latest();
        mq.unsubscribe.and.callFake(() => { mq.streamClosed = true; });
        const closed = jasmine.createSpy('closed');
        client.close(closed);
        expect(closed).not.toHaveBeenCalled();
        jasmine.clock().tick(2000);
        await expectClosedOnce(mq, closed);
        expect(mq.end).toHaveBeenCalledWith(true);
      });

      it('a drop after the ack, during the DISCONNECT (end never calls back): the bounded wait ends it', async () => {
        start();
        const mq = latest();
        mq.end.and.callFake(() => { /* the link died: no close, no callback */ });
        const closed = jasmine.createSpy('closed');
        client.close(closed);
        jasmine.clock().tick(2000);
        await expectClosedOnce(mq, closed);
      });
    });

    it('3 CONNACK refusals (rc 5) → stop, \'refused\'', async () => {
      start();
      const mq = latest();
      jasmine.clock().tick(10000); // the later closes are not within 2 s of a subscribe/publish
      tokens.push(fakeJwt('a', T0 / 1000 + 900), fakeJwt('b', T0 / 1000 + 900), fakeJwt('c', T0 / 1000 + 900));
      mq.drop();
      jasmine.clock().tick(1000);
      await flush();
      mq.refuse(5);
      jasmine.clock().tick(2000);
      await flush();
      mq.refuse(5);
      jasmine.clock().tick(4000);
      await flush();
      expect(states).toEqual(['close']);
      mq.refuse(5);
      expect(states).toEqual(['close', 'refused']);
      jasmine.clock().tick(600000);
      await flush();
      expect(mq.reconnect).toHaveBeenCalledTimes(3);
    });

    it('CONNACK rc 4 (bad username or password) counts too', async () => {
      start();
      const mq = latest();
      jasmine.clock().tick(10000);
      mq.refuse(4);
      for (const wait of [1000, 2000]) {
        tokens.push(fakeJwt('x', T0 / 1000 + 900));
        jasmine.clock().tick(wait);
        await flush();
        mq.refuse(4);
      }
      expect(states).toEqual(['close', 'refused']);
    });

    it('network failures without CONNACK keep backing off', async () => {
      start();
      const mq = latest();
      jasmine.clock().tick(10000);
      mq.drop();
      const waits = [1000, 2000, 4000, 8000, 16000, 30000];
      for (const wait of waits) {
        tokens.push(fakeJwt('n', T0 / 1000 + 900000));
        jasmine.clock().tick(wait);
        await flush();
        mq.drop();
      }
      expect(mq.reconnect).toHaveBeenCalledTimes(waits.length);
      expect(states).toEqual(['close']);
    });

    it('a successful connect resets the CONNACK refusal count', async () => {
      start();
      const mq = latest();
      jasmine.clock().tick(10000);
      mq.refuse(5); // 1 (closes an open connection)
      tokens.push(fakeJwt('a', T0 / 1000 + 900));
      jasmine.clock().tick(1000);
      await flush();
      mq.refuse(5); // 2
      tokens.push(fakeJwt('b', T0 / 1000 + 900));
      jasmine.clock().tick(2000);
      await flush();
      mq.connack(); // reset
      jasmine.clock().tick(10000);
      mq.refuse(5); // 1
      tokens.push(fakeJwt('c', T0 / 1000 + 900));
      jasmine.clock().tick(1000);
      await flush();
      mq.refuse(5); // 2
      expect(states).not.toContain('refused');
    });

    it('an exp beyond setTimeout\'s range does not refresh at once (delay clamped to 2^31-1)', async () => {
      start(fakeJwt('far', T0 / 1000 + 40 * 24 * 3600));
      tokens.push(fakeJwt('next', T0 / 1000 + 80 * 24 * 3600));
      jasmine.clock().tick(1000);
      await flush();
      expect(provider).not.toHaveBeenCalled();
      jasmine.clock().tick(2147483647 - 1000 - 1);
      await flush();
      expect(provider).not.toHaveBeenCalled();
      jasmine.clock().tick(1);
      await flush();
      expect(provider).toHaveBeenCalledTimes(1);
    });

    it('REST Authorization is \'Bearer <latest token>\' in provider mode, raw token otherwise', async () => {
      const req = spyOn(Chat21Client as any, 'myrequest').and.stub();
      const header = spyOn(XMLHttpRequest.prototype, 'setRequestHeader').and.stub();
      spyOn(XMLHttpRequest.prototype, 'send').and.stub();
      // legacy
      client.connect('u-1', 'chat21-token-1', () => { });
      client.groupData('g-1', () => { });
      client.lastConversations(false, () => { });
      expect(req.calls.mostRecent().args[0].headers.Authorization).toBe('chat21-token-1');
      expect(header).toHaveBeenCalledWith('authorization', 'chat21-token-1');
      // provider mode, after a reconnect with a fresh token
      const first = fakeJwt('t0', T0 / 1000 + 300);
      client.close();
      start(first);
      client.groupData('g-1', () => { });
      expect(req.calls.mostRecent().args[0].headers.Authorization).toBe('Bearer ' + first);
      const fresh = fakeJwt('t1', T0 / 1000 + 600);
      tokens.push(fresh);
      latest().drop();
      jasmine.clock().tick(1000);
      await flush();
      client.groupData('g-1', () => { });
      client.lastMessages('c-1', () => { });
      expect(req.calls.mostRecent().args[0].headers.Authorization).toBe('Bearer ' + fresh);
      expect(header).toHaveBeenCalledWith('authorization', 'Bearer ' + fresh);
    });

    it('setTokenProvider(null) → the next connect is today\'s connect', () => {
      client.setTokenProvider(provider);
      client.setTokenProvider(null);
      client.connect('u-1', 'chat21-token-1', () => { });
      expect(latest().options.reconnectPeriod).toBe(1000);
      expect('clean' in latest().options).toBeFalse();
    });

    it('no token in any log call (spy on the logger)', async () => {
      const methods = ['log', 'info', 'warn', 'error', 'debug'];
      const spies = methods.map(m => spyOn(console as any, m).and.stub());
      spyOn(Chat21Client as any, 'myrequest').and.stub();
      const used: string[] = [];
      const t0 = fakeJwt('t0', T0 / 1000 + 120);
      used.push(t0);
      start(t0);
      // planned refresh
      const t1 = fakeJwt('t1', T0 / 1000 + 420);
      used.push(t1);
      tokens.push(t1);
      jasmine.clock().tick(90000);
      await flush();
      latest().connack();
      // unplanned close + reconnect
      const t2 = fakeJwt('t2', T0 / 1000 + 900);
      used.push(t2);
      tokens.push(t2);
      jasmine.clock().tick(5000);
      latest().drop();
      jasmine.clock().tick(1000);
      await flush();
      latest().emit('error', new Error('Connection refused: Not authorized'));
      client.groupData('g-1', () => { });
      client.close();
      const text = spies.map(s => s.calls.allArgs().map(args => args.map(a => {
        try { return typeof a === 'string' ? a : JSON.stringify(a) + String(a); } catch (e) { return String(a); }
      }).join(' ')).join('\n')).join('\n');
      expect(spies.some(s => s.calls.count() > 0)).toBeTrue();
      for (const t of used) {
        expect(text).not.toContain(t);
        expect(text).not.toContain(t.split('.')[1]);
        expect(text).not.toContain(t.split('.')[2]);
      }
    });
  });
});
