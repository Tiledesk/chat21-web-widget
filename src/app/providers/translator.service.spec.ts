import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { AppConfigService } from './app-config.service';
import { Globals } from './../utils/globals';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { TestBed, inject } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { TranslatorService } from './translator.service';

describe('TranslatorService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
    imports: [TranslateModule.forRoot()],
    providers: [
        TranslatorService,
        Globals,
        AppConfigService,
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideHttpClientTesting()
    ]
});
  });

  it('should be created', inject([TranslatorService], (service: TranslatorService) => {
    expect(service).toBeTruthy();
  }));

  describe('initI18n when the server answers with another language (WCAG 3.1.1)', () => {
    let service: TranslatorService;
    let http: HttpTestingController;
    let translate: TranslateService;

    beforeEach(() => {
      service = TestBed.inject(TranslatorService);
      http = TestBed.inject(HttpTestingController);
      translate = TestBed.inject(TranslateService);
      spyOn(TestBed.inject(AppConfigService), 'getConfig').and.returnValue({} as any);
      TestBed.inject(Globals).projectid = 'p1';
    });

    afterEach(() => document.documentElement.setAttribute('lang', 'en'));

    async function run(lang: string, local: any, remote: any) {
      TestBed.inject(Globals).lang = lang;
      const done = service.initI18n();
      const localReq = http.expectOne(r => r.url.endsWith(`/assets/i18n/${lang}.json`));
      if (local) { localReq.flush(local); } else {
        localReq.flush('', { status: 404, statusText: 'Not Found' });
        http.expectOne(r => r.url.endsWith('/assets/i18n/en.json')).flush({ NEW_CONVERSATION: 'New conversation' });
      }
      http.expectOne(r => r.url.endsWith('/labels/' + lang.toUpperCase())).flush(remote);
      await done;
    }

    it('keeps the local labels of the asked language when the remote ones are in the project language', async () => {
      await run('es', { NEW_CONVERSATION: 'Nueva conversación' }, { lang: 'IT', data: { NEW_CONVERSATION: 'Nuova conversazione' } });
      expect(translate.instant('NEW_CONVERSATION')).toBe('Nueva conversación');
      expect(document.documentElement.lang).toBe('es');
    });

    it('uses the remote labels when they are in the asked language', async () => {
      await run('es', { NEW_CONVERSATION: 'Nueva conversación' }, { lang: 'ES', data: { NEW_CONVERSATION: 'Nueva charla' } });
      expect(translate.instant('NEW_CONVERSATION')).toBe('Nueva charla');
      expect(document.documentElement.lang).toBe('es');
    });

    it('without a local file, shows the remote labels and declares their real language', async () => {
      await run('de', null, { lang: 'IT', data: { NEW_CONVERSATION: 'Nuova conversazione' } });
      expect(translate.instant('NEW_CONVERSATION')).toBe('Nuova conversazione');
      expect(document.documentElement.lang).toBe('it');
    });
  });
});
