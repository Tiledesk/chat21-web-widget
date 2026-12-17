import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from 'src/app/providers/app-config.service';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import { TiledeskAuthService } from 'src/chat21-core/providers/tiledesk/tiledesk-auth.service';
import { OpenAiVoiceProviderService } from './STT&TTS/openai-voice.provider';
import { VoiceStreamingService } from './voice-streaming.service';

/** Fake values only. */
const BEARER = 'Bearer visitor-jwt-1';
const LEGACY = 'JWT legacy-token';
const PROXY_API = 'http://voice.test';

describe('voice in a visitor-token session', () => {
  let visitorSession: boolean;
  let g: any;
  let http: HttpTestingController;
  let wsCtor: jasmine.Spy;
  const realWebSocket = (window as any).WebSocket;

  beforeEach(() => {
    LoggerInstance.setInstance(jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error']));
    visitorSession = true;
    g = { tiledeskToken: BEARER, jwt: null, projectid: 'proj1', recipientId: 'support-group-proj1-r1' };
    wsCtor = jasmine.createSpy('WebSocket').and.callFake(function (this: any) {
      this.close = () => undefined;
      this.send = () => undefined;
    });
    (window as any).WebSocket = wsCtor;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AppConfigService,
          useValue: { g, getConfig: () => ({ voiceProxyWsBaseUrl: 'ws://voice.test/ws/voice', voiceProxyApiBaseUrl: PROXY_API }) },
        },
        { provide: TiledeskAuthService, useValue: { isVisitorSession: () => visitorSession } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    (window as any).WebSocket = realWebSocket;
    http.verify();
  });

  it('voice in a visitor-token session does not open the WebSocket (no token in a URL)', async () => {
    const service = TestBed.inject(VoiceStreamingService);
    await expectAsync(service.start({
      token: BEARER, sender: 'v-1', recipient: 'support-group-proj1-r1', wsBaseUrl: 'ws://voice.test/ws/voice',
    })).toBeRejected();
    expect(wsCtor).not.toHaveBeenCalled();
    expect(service.connectionState).not.toBe('connecting');
  });

  it('legacy session: start() still opens the WebSocket as today', async () => {
    visitorSession = false;
    const service = TestBed.inject(VoiceStreamingService);
    const p = service.start({
      token: LEGACY, sender: 'u-1', recipient: 'support-group-proj1-r1', wsBaseUrl: 'ws://voice.test/ws/voice',
    }).catch(() => null);
    for (let i = 0; i < 20; i++) { await Promise.resolve(); }
    expect(wsCtor).toHaveBeenCalledTimes(1);
    expect(String(wsCtor.calls.mostRecent().args[0])).toContain('token=');
    await service.stop({ discard: true }).catch(() => null);
    void p;
  });

  it('speech proxy STT / TTS: no request, and never the visitor token, in a visitor-token session', async () => {
    const provider = TestBed.inject(OpenAiVoiceProviderService);
    await expectAsync(provider.transcribe({ audio: new Blob(['x']), mimeType: 'audio/webm' } as any)).toBeRejected();
    await expectAsync(provider.synthesize({ text: 'hi' } as any)).toBeRejected();
    http.expectNone(() => true);
  });

  it('speech proxy TTS: legacy sends the JWT header as today', async () => {
    visitorSession = false;
    g.tiledeskToken = LEGACY;
    const provider = TestBed.inject(OpenAiVoiceProviderService);
    const p = provider.synthesize({ text: 'hi' } as any);
    const req = http.expectOne(PROXY_API + '/api/tts');
    expect(req.request.headers.get('Authorization')).toBe(LEGACY);
    req.flush(new Blob(['a']));
    await p;
  });
});
