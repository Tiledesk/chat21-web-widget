import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { AppConfigService } from 'src/app/providers/app-config.service';
import { TiledeskAuthService } from './tiledesk-auth.service';
import { visitorAuthInterceptor } from './visitor-auth.interceptor';
import { VisitorSessionService } from './visitor-session.service';

/** Test-only helpers for specs of services that run in visitor-token sessions. Fake values only. */
export const TEST_API = 'http://api.test/api/';
export const TEST_BEARER = 'Bearer visitor-jwt-1';
export const TEST_LEGACY_TOKEN = 'JWT legacy-storage-token';

export interface VisitorTestEnv {
  config: any;
  auth: { isVisitorSession: jasmine.Spy; getTiledeskToken: jasmine.Spy; getCurrentUser: jasmine.Spy };
  visitor: any;
  setVisitorSession(on: boolean): void;
}

/**
 * Providers with the real interceptor registered, a fake visitor session holding TEST_BEARER,
 * and a fake TiledeskAuthService whose isVisitorSession() the spec switches.
 */
export function visitorTestEnv(): { env: VisitorTestEnv; providers: any[] } {
  const config: any = { apiUrl: TEST_API, baseImageUrl: TEST_API, authMode: 'legacy' };
  let on = false;
  const auth = {
    isVisitorSession: jasmine.createSpy('isVisitorSession').and.callFake(() => on),
    getTiledeskToken: jasmine.createSpy('getTiledeskToken').and.callFake(() => on ? TEST_BEARER : TEST_LEGACY_TOKEN),
    getCurrentUser: jasmine.createSpy('getCurrentUser').and.returnValue({ uid: 'v-1' }),
  };
  const visitor = jasmine.createSpyObj('VisitorSessionService', ['token', 'renewNow', 'current', 'tokenSync', 'isOwnToken']);
  visitor.current.and.callFake(() => on ? { visitorId: 'v-1', bearer: TEST_BEARER, expiresAt: Date.now() + 900000 } : null);
  visitor.token.and.returnValue(Promise.resolve(TEST_BEARER));
  visitor.tokenSync.and.callFake(() => on ? TEST_BEARER : null);
  visitor.isOwnToken.and.callFake((v: string) => String(v || '').replace(/^(Bearer|JWT)\s+/i, '') === 'visitor-jwt-1');
  const env: VisitorTestEnv = {
    config, auth, visitor,
    setVisitorSession(value: boolean) {
      on = value;
      config.authMode = value ? 'keycloak' : 'legacy';
    },
  };
  return {
    env,
    providers: [
      provideHttpClient(withInterceptors([visitorAuthInterceptor])),
      provideHttpClientTesting(),
      { provide: AppConfigService, useValue: { getConfig: () => config, g: {} } },
      { provide: TiledeskAuthService, useValue: auth },
      { provide: VisitorSessionService, useValue: visitor },
    ],
  };
}
