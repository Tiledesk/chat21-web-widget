import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppStorageService } from '../abstract/app-storage.service';
import { LoggerInstance } from '../logger/loggerInstance';
import { TiledeskRequestsService } from './tiledesk-requests.service';
import { TEST_API, TEST_BEARER, TEST_LEGACY_TOKEN, visitorTestEnv, VisitorTestEnv } from './visitor-auth.testing';

const PROJECT = 'proj1';

async function flush() {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

describe('TiledeskRequestsService on visitor tokens', () => {
  let env: VisitorTestEnv;
  let service: TiledeskRequestsService;
  let http: HttpTestingController;
  let storage: jasmine.SpyObj<AppStorageService>;

  beforeEach(() => {
    LoggerInstance.setInstance(jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error']));
    const t = visitorTestEnv();
    env = t.env;
    storage = jasmine.createSpyObj('AppStorageService', ['getItem', 'setItem', 'removeItem']);
    storage.getItem.and.callFake((key: string) => key === 'tiledeskToken' ? TEST_LEGACY_TOKEN : null);
    TestBed.configureTestingModule({
      providers: [TiledeskRequestsService, { provide: AppStorageService, useValue: storage }, ...t.providers],
    });
    service = TestBed.inject(TiledeskRequestsService);
    http = TestBed.inject(HttpTestingController);
    service.initialize(TEST_API, PROJECT);
  });

  afterEach(() => http.verify());

  describe('visitor-token session', () => {
    beforeEach(() => env.setVisitorSession(true));

    it('getMyRequests: no stale storage token; the interceptor\'s Bearer is on the wire', async () => {
      const p = service.getMyRequests();
      await flush();
      const req = http.expectOne(TEST_API + PROJECT + '/requests/me?preflight=true');
      expect(req.request.headers.get('Authorization')).toBe(TEST_BEARER);
      expect(req.request.headers.get('Content-Type')).toBe('application/json');
      req.flush({ requests: [] });
      await p;
      expect(storage.getItem).not.toHaveBeenCalledWith('tiledeskToken');
    });

    it('closeSupportGroup: Bearer from the interceptor, storage token not read', async () => {
      const p = service.closeSupportGroup('support-group-1');
      await flush();
      const req = http.expectOne(TEST_API + PROJECT + '/requests/support-group-1/closeg');
      expect(req.request.headers.get('Authorization')).toBe(TEST_BEARER);
      req.flush({});
      await p;
      expect(storage.getItem).not.toHaveBeenCalledWith('tiledeskToken');
    });

    it('sendMessageToRequest: the token passed in (a captured, maybe stale value) is not used', async () => {
      const p = service.sendMessageToRequest('support-group-1', 'Bearer an-old-captured-token', { text: 'hi' });
      await flush();
      const req = http.expectOne(TEST_API + PROJECT + '/requests/support-group-1/messages');
      expect(req.request.headers.get('Authorization')).toBe(TEST_BEARER);
      req.flush({});
      await p;
    });
  });

  describe('legacy', () => {
    it('getMyRequests reads the storage token per call and sends it as today', async () => {
      const p = service.getMyRequests();
      await flush();
      const req = http.expectOne(TEST_API + PROJECT + '/requests/me?preflight=true');
      expect(req.request.headers.keys().sort()).toEqual(['Authorization', 'Content-Type']);
      expect(req.request.headers.get('Authorization')).toBe(TEST_LEGACY_TOKEN);
      req.flush({ requests: [] });
      await p;
      expect(storage.getItem).toHaveBeenCalledWith('tiledeskToken');
      expect(env.visitor.token).not.toHaveBeenCalled();
    });

    it('closeSupportGroup headers as today', async () => {
      const p = service.closeSupportGroup('sg');
      await flush();
      const req = http.expectOne(TEST_API + PROJECT + '/requests/sg/closeg');
      expect(req.request.headers.keys().sort()).toEqual(['Accept', 'Authorization', 'Content-Type']);
      expect(req.request.headers.get('Authorization')).toBe(TEST_LEGACY_TOKEN);
      req.flush({});
      await p;
    });

    it('sendMessageToRequest sends the token passed in', async () => {
      const p = service.sendMessageToRequest('sg', 'JWT passed-in', { text: 'hi' });
      await flush();
      const req = http.expectOne(TEST_API + PROJECT + '/requests/sg/messages');
      expect(req.request.headers.get('Authorization')).toBe('JWT passed-in');
      expect(req.request.body).toEqual({ text: 'hi', preflight: true });
      req.flush({});
      await p;
    });
  });
});
