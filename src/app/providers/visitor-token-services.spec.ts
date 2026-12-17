import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Globals } from '../utils/globals';
import { LoggerInstance } from 'src/chat21-core/providers/logger/loggerInstance';
import {
  TEST_API, TEST_BEARER, TEST_LEGACY_TOKEN, visitorTestEnv, VisitorTestEnv,
} from 'src/chat21-core/providers/tiledesk/visitor-auth.testing';
import { StarRatingWidgetService } from './star-rating-widget.service';
import { UrlPreviewService } from './url-preview.service';

const PROJECT = 'proj1';
/** a stale bearer still in g.tiledeskToken (fake value) */
const STALE_BEARER = 'Bearer visitor-jwt-0';

async function flush() {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

describe('url preview and star rating on visitor tokens', () => {
  let env: VisitorTestEnv;
  let http: HttpTestingController;
  let g: any;

  beforeEach(() => {
    LoggerInstance.setInstance(jasmine.createSpyObj('logger', ['debug', 'log', 'warn', 'info', 'error']));
    const t = visitorTestEnv();
    env = t.env;
    g = { projectid: PROJECT, recipientId: 'support-group-' + PROJECT + '-r1', tiledeskToken: TEST_LEGACY_TOKEN };
    TestBed.configureTestingModule({
      providers: [UrlPreviewService, StarRatingWidgetService, { provide: Globals, useValue: g }, ...t.providers],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('visitor-token session', () => {
    beforeEach(() => {
      env.setVisitorSession(true);
      g.tiledeskToken = STALE_BEARER;
    });

    it('url preview: no hand-set token, the interceptor\'s Bearer is on the wire', async () => {
      const p = TestBed.inject(UrlPreviewService).previewUrls(['https://a.test']);
      await flush();
      const req = http.expectOne(TEST_API + PROJECT + '/url-preview');
      expect(req.request.headers.get('Authorization')).toBe(TEST_BEARER);
      expect(req.request.headers.get('Accept')).toBe('application/json');
      req.flush([]);
      await p;
    });

    it('star rating: no hand-set token, the interceptor\'s Bearer is on the wire', async () => {
      TestBed.inject(StarRatingWidgetService).httpSendRate(5, 'ok').subscribe({ error: () => { } });
      await flush();
      const req = http.expectOne(TEST_API + PROJECT + '/requests/support-group-' + PROJECT + '-r1/rating');
      expect(req.request.headers.get('Authorization')).toBe(TEST_BEARER);
      req.flush({});
    });
  });

  describe('legacy', () => {
    it('url preview sends g.tiledeskToken as today', async () => {
      const p = TestBed.inject(UrlPreviewService).previewUrls(['https://a.test']);
      await flush();
      const req = http.expectOne(TEST_API + PROJECT + '/url-preview');
      expect(req.request.headers.keys().sort()).toEqual(['Accept', 'Authorization', 'Content-Type']);
      expect(req.request.headers.get('Authorization')).toBe(TEST_LEGACY_TOKEN);
      req.flush([]);
      await p;
      expect(env.visitor.token).not.toHaveBeenCalled();
    });

    it('star rating sends g.tiledeskToken as today', async () => {
      TestBed.inject(StarRatingWidgetService).httpSendRate(5, 'ok').subscribe({ error: () => { } });
      await flush();
      const req = http.expectOne(TEST_API + PROJECT + '/requests/support-group-' + PROJECT + '-r1/rating');
      expect(req.request.headers.keys().sort()).toEqual(['Accept', 'Authorization', 'Content-Type']);
      expect(req.request.headers.get('Authorization')).toBe(TEST_LEGACY_TOKEN);
      req.flush({});
    });
  });
});
