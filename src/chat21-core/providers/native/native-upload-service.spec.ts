import { HttpClient } from '@angular/common/http';
import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppStorageService } from '../abstract/app-storage.service';
import { LoggerInstance } from '../logger/loggerInstance';
import { TEST_API, TEST_BEARER, TEST_LEGACY_TOKEN, visitorTestEnv, VisitorTestEnv } from '../tiledesk/visitor-auth.testing';
import { NativeUploadService } from './native-upload-service';

const PROJECT = 'proj1';

async function flush() {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

function upload(type = 'application/pdf') {
  return { file: new File(['x'], 'a.pdf', { type }) } as any;
}

describe('NativeUploadService', () => {
  let env: VisitorTestEnv;
  let service: NativeUploadService;
  let http: HttpTestingController;
  let storage: jasmine.SpyObj<AppStorageService>;
  let stored: string;

  beforeEach(() => {
    LoggerInstance.setInstance(jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error']));
    const t = visitorTestEnv();
    env = t.env;
    stored = TEST_LEGACY_TOKEN;
    storage = jasmine.createSpyObj('AppStorageService', ['getItem', 'setItem', 'removeItem']);
    storage.getItem.and.callFake((key: string) => key === 'tiledeskToken' ? stored : null);
    TestBed.configureTestingModule({
      providers: [
        { provide: AppStorageService, useValue: storage },
        // as app.module's uploadFactory builds it
        { provide: NativeUploadService, deps: [HttpClient], useFactory: (client: HttpClient) => {
          const s = new NativeUploadService(client, storage);
          s.setBaseUrl(TEST_API);
          return s;
        } },
        ...t.providers,
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('visitor-token session: token read per call (never captured in initialize()), Bearer from the interceptor', async () => {
    env.setVisitorSession(true);
    service = TestBed.inject(NativeUploadService);
    service.initialize(PROJECT);
    expect(storage.getItem).not.toHaveBeenCalledWith('tiledeskToken');

    let p = service.uploadFile('v-1', upload());
    await flush();
    let req = http.expectOne(TEST_API + PROJECT + '/files/chat');
    expect(req.request.headers.get('Authorization')).toBe(TEST_BEARER);
    req.flush({ filename: 'f' });
    await p;

    p = service.upload('v-1', upload('image/png'));
    await flush();
    req = http.expectOne(TEST_API + 'images/users');
    expect(req.request.headers.get('Authorization')).toBe(TEST_BEARER);
    req.flush({ filename: 'f' });
    await p;

    const d = service.deleteFile('v-1', 'files?path=uploads/x');
    await flush();
    req = http.expectOne(TEST_API + PROJECT + '/files?path=uploads/x');
    expect(req.request.headers.get('Authorization')).toBe(TEST_BEARER);
    req.flush({});
    await d;
    expect(storage.getItem).not.toHaveBeenCalledWith('tiledeskToken');
  });

  it('legacy: storage token captured in initialize() and sent as today', async () => {
    service = TestBed.inject(NativeUploadService);
    service.initialize(PROJECT);
    expect(storage.getItem).toHaveBeenCalledWith('tiledeskToken');
    stored = 'JWT changed-later';
    const p = service.uploadFile('u-1', upload());
    await flush();
    const req = http.expectOne(TEST_API + PROJECT + '/files/chat');
    expect(req.request.headers.keys()).toEqual(['Authorization']);
    expect(req.request.headers.get('Authorization')).toBe(TEST_LEGACY_TOKEN);
    req.flush({ filename: 'f' });
    await p;
    expect(env.visitor.token).not.toHaveBeenCalled();
  });
});
