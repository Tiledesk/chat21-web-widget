import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { environment } from '../../environments/environment';

import { throwError as observableThrowError } from 'rxjs';
import { catchError } from 'rxjs/operators';
// import 'rxjs/add/observable/throw';
// import 'rxjs/add/operator/catch';
import { Globals } from '../utils/globals';

import { LoggerService } from '../../chat21-core/providers/abstract/logger.service';
import { LoggerInstance } from '../../chat21-core/providers/logger/loggerInstance';
import { AppConfigService } from './app-config.service';

@Injectable()
export class TranslatorService {

  private defaultLanguage = 'en'; // default language
  private language: string; // user language
  private logger: LoggerService = LoggerInstance.getInstance()

  translated_string: any;
  baseLocation: string;
  remoteTranslationsUrl: string;

  constructor(
    private _translate: TranslateService,
    public http: HttpClient,
    public g: Globals,
    public appConfigService: AppConfigService
  ) {

    let windowContext: Window = window;
    if (window.frameElement && window.frameElement.getAttribute('tiledesk_context') === 'parent') {
      windowContext = window.parent;
    }

    if (windowContext['tiledesk']) {
      this.baseLocation = windowContext['tiledesk'].getBaseLocation();
      // console.log(`»»»» initI18n baseLocation`, this.baseLocation);
    }

    // this.initializeTransaltorService()

  }

  /**
   *
   * Return the browser language
   * used by humanWaitingTime in list-conversation
   *
   * @returns
   */
  public getLanguage() {
    return this.language;
    // return this._translate.getBrowserLang();
  }

  /** @unused method not used */
  initializeTransaltorService() {

    this._translate.setDefaultLang('it');
    const browserLang = this._translate.getBrowserLang();
    this.logger.debug('[TRANSLATOR-SERV] initializeTransaltorService--> DEVICE LANG ', browserLang);
    if (browserLang) {
          if (browserLang === 'it') {
              this._translate.use('it');
              this.http.get(this.baseLocation + `/assets/i18n/${browserLang}.json`).subscribe(data=> {
                this._translate.setTranslation('it', JSON.parse(data['_body']));
                this._translate.get('LABEL_PREVIEW').subscribe(res => {
                });
              })
              // this._translate.setTranslation('it', './assets/i18n/en.json')
          } else {
              this._translate.use('en');
              // this.http.get(this.baseLocation + `/assets/i18n/${browserLang}.json`).subscribe(data=> console.log('ress lang', data))
          }
      }
  
  }


  getTranslationFileUrl(browserLang) {
    this.remoteTranslationsUrl = environment.remoteTranslationsUrl;
    // console.log(`»»»» initI18n remoteTranslationsUrl`, this.remoteTranslationsUrl);
    const remoteTranslationsUrl = this.appConfigService.getConfig().remoteTranslationsUrl;
    if (remoteTranslationsUrl) {
      this.remoteTranslationsUrl = remoteTranslationsUrl;
    }
    // console.log(`»»»» initI18n remoteTranslationsUrl2`, this.appConfigService.getConfig());
    // console.log(`»»»» getTranslationFileUrl `, this.remoteTranslationsUrl);
    if (environment.loadRemoteTranslations) {
      return this.remoteTranslationsUrl + this.g.projectid + '/labels/' + browserLang.toUpperCase();
    } else {
      return this.baseLocation + `/assets/i18n/${browserLang}.json`;
    }
  }

  // https://github.com/ngx-translate/core/issues/282
  initI18n(): Promise<any> {
    this._translate.addLangs(['en', 'it', 'es', 'fr']);
    this.logger.debug('[TRANSLATOR-SERV]»»»» initI18n getLangs ', this._translate.getLangs());

    // Set the default language for translation strings.
    const defaultLanguage = 'en';
    this.logger.debug('[TRANSLATOR-SERV] »»»» initI18n setDefaultLang ');
    this._translate.setDefaultLang(defaultLanguage);
    this.language = defaultLanguage;
    // Detect user language.
    let browserLang = this._translate.getBrowserLang();
    if (this.g.lang && this.g.lang !== '') {
      browserLang = this.g.lang;
      this.language = this.g.lang
    } else {
      this.g.lang = browserLang;
    }

    // URL del file di traduzione locale
    const localUrlLang = this.baseLocation + `/assets/i18n/${browserLang}.json`;
    const localUrlDefaultLang = this.baseLocation + `/assets/i18n/${defaultLanguage}.json`;

    // Try to load the I18N JSON file for the detected language
    return new Promise((resolve, reject) => {
      const that = this;
      
      // STEP 1: Carica prima il file di traduzione locale della lingua selezionata
      this.logger.debug(`[TRANSLATOR-SERV] »»»» initI18n Loading local translation file: ${localUrlLang}`);
      let loadedFromDefault = false;
      
      this.http.get(localUrlLang).pipe(
        catchError((error: any) => {
          // Se il file locale della lingua selezionata non esiste, carica il file locale della lingua di default
          this.logger.debug(`[TRANSLATOR-SERV] »»»» initI18n Local file '${browserLang}.json' not found, loading default language from local`);
          loadedFromDefault = true;
          return this.http.get(localUrlDefaultLang).pipe(
            catchError((defaultError: any) => {
              // Se anche il default fallisce, restituisci un Observable vuoto
              this.logger.error(`[TRANSLATOR-SERV] »»»» initI18n Failed to load both '${browserLang}.json' and '${defaultLanguage}.json' - ERROR `, defaultError);
              return observableThrowError(defaultError);
            })
          );
        })
      ).subscribe(
        (localData: any) => {
          // Estrai i dati di traduzione (gestisci sia formato con 'data' che formato diretto)
          const translationData = localData['data'] || localData;
          
          // Imposta la lingua di base: se abbiamo caricato dal default locale, usa quello temporaneamente
          const localLangToUse = loadedFromDefault ? defaultLanguage : browserLang;
          this.language = localLangToUse.toLowerCase();
          this.g.lang = localLangToUse;
          this._translate.use(localLangToUse);
          
          this.logger.debug(`[TRANSLATOR-SERV] »»»» initI18n Local translation loaded successfully for '${localLangToUse}'`);
          this.translateWithBrowserLang(translationData, this.language);
          
          // STEP 2: Carica da remoto il file della lingua selezionata (sempre browserLang, non il default)
          // e sovrascrive le traduzioni locali
          if (environment.loadRemoteTranslations) {
            // Usa sempre browserLang per il caricamento remoto, non localLangToUse
            const remoteUrl = this.getTranslationFileUrl(browserLang);
            this.logger.debug(`[TRANSLATOR-SERV] »»»» initI18n Attempting to load remote translation for '${browserLang}' from: ${remoteUrl}`);
            
            this.http.get(remoteUrl).pipe(
              catchError((remoteError: any) => {
                // Se il caricamento remoto fallisce, mantieni le traduzioni locali già caricate
                this.logger.debug(`[TRANSLATOR-SERV] »»»» initI18n Remote translation for '${browserLang}' failed, keeping local translations`, remoteError);
                // Se avevamo caricato il default locale, mantieni la lingua selezionata comunque
                if (loadedFromDefault) {
                  this.language = browserLang.toLowerCase();
                  this.g.lang = browserLang;
                  this._translate.use(browserLang);
                }
                resolve(true);
                return observableThrowError(remoteError);
              })
            ).subscribe(
              (remoteData: any) => {
                // Sovrascrivi le traduzioni con quelle remote della lingua selezionata
                // the server answers with the project language when it has no labels for browserLang
                // (e.g. EN asked, IT returned): those texts would sit under lang="en" (WCAG 3.1.1)
                const remoteLang = (remoteData && typeof remoteData['lang'] === 'string') ? remoteData['lang'].toLowerCase().substring(0, 2) : null;
                const otherLanguage = !!remoteLang && remoteLang !== browserLang.toLowerCase().substring(0, 2);
                if (remoteData && remoteData['data'] && otherLanguage && !loadedFromDefault) {
                  // the local file of browserLang is already loaded: keep it
                  this.logger.debug(`[TRANSLATOR-SERV] »»»» initI18n Remote labels are in '${remoteLang}', not '${browserLang}': keeping local translations`);
                } else if (remoteData && remoteData['data'] && otherLanguage) {
                  // no local file for browserLang: the remote labels are better than the English default,
                  // but the page declares their real language
                  this.language = browserLang.toLowerCase();
                  this.g.lang = browserLang;
                  this.translateWithBrowserLang(remoteData['data'], this.language);
                  this.syncDocumentLang(remoteLang);
                } else if (remoteData && remoteData['data']) {
                  this.logger.debug(`[TRANSLATOR-SERV] »»»» initI18n Remote translation for '${browserLang}' loaded successfully, overwriting local translations`);
                  // Usa sempre la lingua selezionata quando il remoto è disponibile
                  this.language = browserLang.toLowerCase();
                  this.g.lang = browserLang;
                  this._translate.use(browserLang);
                  // Usa merge=true per sovrascrivere le chiavi esistenti mantenendo quelle nuove del remoto
                  this.translateWithBrowserLang(remoteData['data'], this.language);
                } else if (remoteData && !remoteData['data']) {
                  this.logger.debug(`[TRANSLATOR-SERV] »»»» initI18n Remote translation empty, keeping local translations`);
                  // Se il remoto è vuoto, usa comunque la lingua selezionata se avevamo caricato il default
                  if (loadedFromDefault) {
                    this.language = browserLang.toLowerCase();
                    this.g.lang = browserLang;
                    this._translate.use(browserLang);
                  }
                }
                resolve(true);
              },
              (remoteError) => {
                // Questo non dovrebbe mai essere chiamato perché catchError risolve già la promise
                // Ma per sicurezza risolvi comunque
                this.logger.debug(`[TRANSLATOR-SERV] »»»» initI18n Remote translation error handler (should not reach here)`);
                resolve(true);
              },
              () => {
                resolve(true);
              }
            );
          } else {
            // Se le traduzioni remote non sono abilitate, usa la lingua selezionata se avevamo caricato il default
            if (loadedFromDefault) {
              this.language = browserLang.toLowerCase();
              this.g.lang = browserLang;
              this._translate.use(browserLang);
            }
            resolve(true);
          }
        },
        (error) => {
          // Fallback: se anche il file di default locale non esiste, usa solo la lingua di default senza traduzioni
          this.logger.error(`[TRANSLATOR-SERV] »»»» initI18n Failed to load local translation files - ERROR `, error);
          this.language = defaultLanguage;
          this.g.lang = defaultLanguage;
          this._translate.use(defaultLanguage);
          resolve(true);
        }
      );
    });
  }


  private translateWithBrowserLang(data: any, lang: string) {
    this._translate.use(lang);
    this.logger.debug(`[TRANSLATOR-SERV] »»»» initI18n - »»» loadRemoteTranslations ?`, environment.loadRemoteTranslations);
    this._translate.setTranslation(lang, data, true);
    this.syncDocumentLang(lang);
  }

  /**
   * Synchronize the document `<html lang="...">` attribute with the active i18n language
   * (WCAG 3.1.1 Language of Page, EN 301 549 § 9.3.1.1).
   *
   * The widget runs inside its own iframe, so we update the document of that iframe.
   * If the widget is also embedded in a parent page (Tiledesk launcher), the parent
   * page already declares its own `lang`, which we intentionally leave untouched.
   */
  private syncDocumentLang(lang: string) {
    if (!lang) { return; }
    const normalized = lang.toLowerCase().substring(0, 2);
    try {
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.setAttribute('lang', normalized);
      }
    } catch (e) {
      this.logger.warn('[TRANSLATOR-SERV] syncDocumentLang error', e);
    }
  }

  /**
   * Name of the widget iframe in the language of the widget (WCAG 4.1.2, 3.1.2): launch.js
   * creates it with the fixed English "Tiledesk Widget". Only our own iframe (tiledesk_context="parent").
   */
  private syncFrameTitle(title: string) {
    if (!title || title === 'WIDGET_FRAME_TITLE') { return; }
    try {
      const frame = window.frameElement;
      if (frame && frame.getAttribute('tiledesk_context') === 'parent') {
        frame.setAttribute('title', title);
        document.title = title; // the iframe document was "Tilechat Widget"
      }
    } catch (e) {
      this.logger.warn('[TRANSLATOR-SERV] syncFrameTitle error', e);
    }
  }

  /** */
  public translate(globals) {
    // set language

    // this.setLanguage(globals.windowContext, globals.lang);

    const labels: string[] = [
      'LABEL_PLACEHOLDER',
      'LABEL_START_NW_CONV',
      'LABEL_SELECT_TOPIC',
      'LABEL_COMPLETE_FORM',
      'LABEL_FIELD_NAME',
      'LABEL_ERROR_FIELD_NAME',
      'LABEL_FIELD_EMAIL',
      'LABEL_ERROR_FIELD_EMAIL',
      'LABEL_ERROR_FIELD_REQUIRED',
      'LABEL_WRITING',
      'LABEL_SEND_NEW_MESSAGE',
      'AGENT_NOT_AVAILABLE',
      'AGENT_AVAILABLE',
      'GUEST_LABEL',
      'ALL_AGENTS_OFFLINE_LABEL',
      'CALLOUT_TITLE_PLACEHOLDER',
      'CALLOUT_MSG_PLACEHOLDER',
      'ALERT_LEAVE_CHAT',
      'YES',
      'NO',
      'BUTTON_CLOSE_TO_ICON',
      'BUTTON_EDIT_PROFILE',
      'DOWNLOAD_TRANSCRIPT',
      'RATE_CHAT',
      'WELCOME',
      'WELCOME_TITLE',
      'WELCOME_MSG',
      'WELLCOME',
      'WELLCOME_TITLE',
      'WELLCOME_MSG',
      'OPTIONS',
      'SOUND_ON',
      'SOUND_OFF',
      'LOGOUT',
      'CUSTOMER_SATISFACTION',
      'YOUR_OPINION_ON_OUR_CUSTOMER_SERVICE',
      'YOUR_RATING',
      'WRITE_YOUR_OPINION',
      'SUBMIT',
      'THANK_YOU_FOR_YOUR_EVALUATION',
      'YOUR_RATING_HAS_BEEN_RECEIVED',
      'CLOSE',
      'PREV_CONVERSATIONS',
      'BACK',
      'YOU',
      'SHOW_ALL_CONV',
      'START_A_CONVERSATION',
      'NO_CONVERSATION',
      'SEE_PREVIOUS',
      'WAITING_TIME_FOUND',
      'WAITING_TIME_NOT_FOUND',
      'CLOSED',
      'LABEL_PREVIEW',
      'MAX_ATTACHMENT',
      'EMOJI',
      'BUTTON_OPEN_CHAT',
      'WIDGET_FRAME_TITLE',
      'MAX_ATTACHMENT_ERROR'
    ];


    this._translate.get(labels).subscribe(res => {
      // console.log('»»»» initI18n »»»»»» »»»»»» GET TRANSLATED LABELS RES ', res);
      globals.LABEL_PLACEHOLDER = res['LABEL_PLACEHOLDER']
      globals.LABEL_START_NW_CONV = res['LABEL_START_NW_CONV'];
      globals.LABEL_SELECT_TOPIC = res['LABEL_SELECT_TOPIC'];
      globals.LABEL_COMPLETE_FORM = res['LABEL_COMPLETE_FORM'];
      globals.LABEL_FIELD_NAME = res['LABEL_FIELD_NAME'];
      globals.LABEL_ERROR_FIELD_NAME = res['LABEL_ERROR_FIELD_NAME'];
      globals.LABEL_FIELD_EMAIL = res['LABEL_FIELD_EMAIL'];
      globals.LABEL_ERROR_FIELD_EMAIL = res['LABEL_ERROR_FIELD_EMAIL'];
      globals.LABEL_WRITING = res['LABEL_WRITING'];
      globals.LABEL_SEND_NEW_MESSAGE = res['LABEL_SEND_NEW_MESSAGE'];
      globals.AGENT_NOT_AVAILABLE = res['AGENT_NOT_AVAILABLE']; // is used ??
      globals.AGENT_AVAILABLE = res['AGENT_AVAILABLE'];
      globals.GUEST_LABEL = res['GUEST_LABEL'];
      globals.ALL_AGENTS_OFFLINE_LABEL = res['ALL_AGENTS_OFFLINE_LABEL'];
      globals.CALLOUT_TITLE_PLACEHOLDER = res['CALLOUT_TITLE_PLACEHOLDER'];
      globals.CALLOUT_MSG_PLACEHOLDER = res['CALLOUT_MSG_PLACEHOLDER'];
      globals.ALERT_LEAVE_CHAT = res['ALERT_LEAVE_CHAT'];  // is used ??
      globals.YES = res['YES']; // is used ??
      globals.NO = res['NO']; // is used ??
      globals.BUTTON_CLOSE_TO_ICON = res['BUTTON_CLOSE_TO_ICON'];
      globals.BUTTON_EDIT_PROFILE = res['BUTTON_EDIT_PROFILE']; // is used ??
      globals.DOWNLOAD_TRANSCRIPT = res['DOWNLOAD_TRANSCRIPT'];
      globals.RATE_CHAT = res['RATE_CHAT']; // is used ??
      globals.WELCOME = res['WELLCOME'];
      globals.WELCOME_TITLE = res['WELLCOME_TITLE'];
      globals.WELCOME_MSG = res['WELLCOME_MSG'];
      globals.OPTIONS = res['OPTIONS'];
      globals.SOUND_ON = res['SOUND_ON'];
      globals.SOUND_OFF = res['SOUND_OFF'];
      globals.LOGOUT = res['LOGOUT'];
      globals.CUSTOMER_SATISFACTION = res['CUSTOMER_SATISFACTION'];
      globals.YOUR_OPINION_ON_OUR_CUSTOMER_SERVICE = res['YOUR_OPINION_ON_OUR_CUSTOMER_SERVICE'];
      globals.YOUR_RATING = res['YOUR_RATING']; // is used ??
      globals.WRITE_YOUR_OPINION = res['WRITE_YOUR_OPINION'];
      globals.SUBMIT = res['SUBMIT']; // se nn si carica la traduzione nn viene visualizzato il testo e si riname bloccati
      globals.THANK_YOU_FOR_YOUR_EVALUATION = res['THANK_YOU_FOR_YOUR_EVALUATION'];
      globals.YOUR_RATING_HAS_BEEN_RECEIVED = res['YOUR_RATING_HAS_BEEN_RECEIVED'];
      globals.CLOSE = res['CLOSE']; // se nn si carica la traduzione nn viene visualizzato il testo e si riname bloccati
      globals.PREV_CONVERSATIONS = res['PREV_CONVERSATIONS'];
      globals.BACK = res['BACK'];
      globals.YOU = res['YOU'];
      globals.SHOW_ALL_CONV = res['SHOW_ALL_CONV'];
      globals.START_A_CONVERSATION = res['START_A_CONVERSATION']; // is used ??
      globals.NO_CONVERSATION = res['NO_CONVERSATION'];
      globals.SEE_PREVIOUS = res['SEE_PREVIOUS']; // is used ??
      globals.WAITING_TIME_FOUND = res['WAITING_TIME_FOUND'];
      globals.WAITING_TIME_NOT_FOUND = res['WAITING_TIME_NOT_FOUND'];
      globals.CLOSED = res['CLOSED'];
      globals.LABEL_PREVIEW = res['LABEL_PREVIEW']
      globals.LABEL_ERROR_FIELD_REQUIRED= res['LABEL_ERROR_FIELD_REQUIRED']
      globals.MAX_ATTACHMENT = res['MAX_ATTACHMENT']
      globals.MAX_ATTACHMENT_ERROR = res['MAX_ATTACHMENT_ERROR']
      globals.EMOJI = res['EMOJI']
      globals.BUTTON_OPEN_CHAT = res['BUTTON_OPEN_CHAT']
      this.syncFrameTitle(res['WIDGET_FRAME_TITLE'])
      
      
      if(globals.WELCOME_TITLE === 'WELLCOME_TITLE') globals.WELCOME_TITLE = res['WELCOME_TITLE']
      if (!globals.welcomeTitle) {
        globals.welcomeTitle = globals.WELCOME_TITLE;   /** Set the widget welcome message. Value type : string */
      }
      
      if(globals.WELCOME_MSG === 'WELLCOME_MSG') globals.WELCOME_MSG = res['WELCOME_MSG']
      if (!globals.welcomeMsg) {
        globals.welcomeMsg = globals.WELCOME_MSG;       /** Set the widget welcome message. Value type : string */
      }

    }, (error) => {
      this.logger.error('[TRANSLATOR-SERV]»»»»»» »»»»»» GET TRANSLATED LABELS - ERROR ', error);
    }, () => {
      // console.log('»»»»»» »»»»»» GET TRANSLATED LABELS * COMPLETE *');
    });



    // globals.setParameter('lang', this.language);

    // translate

    // console.log('»»»»» globals', globals)
    // globals.LABEL_PLACEHOLDER = this.translateForKey('LABEL_PLACEHOLDER') // done
    // globals.LABEL_START_NW_CONV = this.translateForKey('LABEL_START_NW_CONV'); // done
    // globals.LABEL_SELECT_TOPIC = this.translateForKey('LABEL_SELECT_TOPIC'); // done
    // globals.LABEL_COMPLETE_FORM = this.translateForKey('LABEL_COMPLETE_FORM'); // done
    // globals.LABEL_FIELD_NAME = this.translateForKey('LABEL_FIELD_NAME'); // done
    // globals.LABEL_ERROR_FIELD_NAME = this.translateForKey('LABEL_ERROR_FIELD_NAME'); // done
    // globals.LABEL_FIELD_EMAIL = this.translateForKey('LABEL_FIELD_EMAIL'); // done
    // globals.LABEL_ERROR_FIELD_EMAIL = this.translateForKey('LABEL_ERROR_FIELD_EMAIL'); // done
    // globals.LABEL_WRITING = this.translateForKey('LABEL_WRITING'); // done
    // globals.AGENT_NOT_AVAILABLE = this.translateForKey('AGENT_NOT_AVAILABLE'); // done
    // globals.AGENT_AVAILABLE = this.translateForKey('AGENT_AVAILABLE'); // done
    // globals.GUEST_LABEL = this.translateForKey('GUEST_LABEL'); // done
    // globals.ALL_AGENTS_OFFLINE_LABEL = this.translateForKey('ALL_AGENTS_OFFLINE_LABEL'); // done
    // globals.CALLOUT_TITLE_PLACEHOLDER = this.translateForKey('CALLOUT_TITLE_PLACEHOLDER'); // done
    // globals.CALLOUT_MSG_PLACEHOLDER = this.translateForKey('CALLOUT_MSG_PLACEHOLDER');  // done
    // globals.ALERT_LEAVE_CHAT = this.translateForKey('ALERT_LEAVE_CHAT'); // done
    // globals.YES = this.translateForKey('YES');  // done
    // globals.NO = this.translateForKey('NO'); // done
    // globals.BUTTON_CLOSE_TO_ICON = this.translateForKey('BUTTON_CLOSE_TO_ICON');  // done
    // globals.BUTTON_EDIT_PROFILE = this.translateForKey('BUTTON_EDIT_PROFILE');   // done
    // globals.DOWNLOAD_TRANSCRIPT = this.translateForKey('DOWNLOAD_TRANSCRIPT'); // done
    // globals.RATE_CHAT = this.translateForKey('RATE_CHAT'); // done
    // globals.WELLCOME_TITLE = this.translateForKey('WELLCOME_TITLE');  // done
    // globals.WELLCOME_MSG = this.translateForKey('WELLCOME_MSG'); // done
    // globals.OPTIONS = this.translateForKey('OPTIONS'); // done
    // globals.SOUND_ON = this.translateForKey('SOUND_ON'); // done
    // globals.SOUND_OFF = this.translateForKey('SOUND_OFF'); // done
    // globals.LOGOUT = this.translateForKey('LOGOUT'); // done
    // globals.CUSTOMER_SATISFACTION = this.translateForKey('CUSTOMER_SATISFACTION'); // done
    // globals.YOUR_OPINION_ON_OUR_CUSTOMER_SERVICE = this.translateForKey('YOUR_OPINION_ON_OUR_CUSTOMER_SERVICE'); // done
    // globals.DOWNLOAD_TRANSCRIPT = this.translateForKey('DOWNLOAD_TRANSCRIPT'); // done
    // globals.YOUR_RATING = this.translateForKey('YOUR_RATING'); // done
    // globals.WRITE_YOUR_OPINION = this.translateForKey('WRITE_YOUR_OPINION'); // done
    // globals.SUBMIT = this.translateForKey('SUBMIT'); // done
    // globals.THANK_YOU_FOR_YOUR_EVALUATION = this.translateForKey('THANK_YOU_FOR_YOUR_EVALUATION'); // done
    // globals.YOUR_RATING_HAS_BEEN_RECEIVED = this.translateForKey('YOUR_RATING_HAS_BEEN_RECEIVED'); // done
    // globals.CLOSE = this.translateForKey('CLOSE'); // done
    // globals.PREV_CONVERSATIONS = this.translateForKey('PREV_CONVERSATIONS'); // done
    // globals.YOU = this.translateForKey('YOU'); // done
    // globals.SHOW_ALL_CONV = this.translateForKey('SHOW_ALL_CONV'); // done
    // globals.START_A_CONVERSATION = this.translateForKey('START_A_CONVERSATION'); // done
    // globals.NO_CONVERSATION = this.translateForKey('NO_CONVERSATION'); // done
    // globals.SEE_PREVIOUS = this.translateForKey('SEE_PREVIOUS'); // done
    // globals.WAITING_TIME_FOUND = this.translateForKey('WAITING_TIME_FOUND'); // done
    // globals.WAITING_TIME_NOT_FOUND = this.translateForKey('WAITING_TIME_NOT_FOUND'); // done
    // globals.CLOSED = this.translateForKey('CLOSED');

    // if (!globals.wellcomeTitle) {
    //   globals.wellcomeTitle = globals.WELLCOME_TITLE;   /** Set the widget welcome message. Value type : string */
    // }
    // if (!globals.wellcomeMsg) {
    //   globals.wellcomeMsg = globals.WELLCOME_MSG;       /** Set the widget welcome message. Value type : string */
    // }


  }


  /**
  * Return the browser language if it is detected, an epty string otherwise
  * @returns the browser language
  */
  // public getBrowserLanguage(windowContext) {
  //   // console.log('windowContext', windowContext);
  //   const browserLanguage = windowContext.navigator.language;
  //   return !browserLanguage ? undefined : browserLanguage;
  // }

  /**
   * Set the language in which to translate.
   * If it is provided a not valid language it will use the default language (en)
   * @param language the language
   */
  // public setLanguage(windowContext, language) {
  //   // console.log('windowContext-language', windowContext, language);
  //   // set the user languge if it is valid.
  //   // if the user language is not valid, try to get the browser language.
  //   // if the browser language is not valid, it use the default language (en)
  //   if (!language) {
  //     // user language not valid
  //     if (this.getBrowserLanguage(windowContext) !== undefined) {
  //       // browser language valid
  //       this.language = this.getBrowserLanguage(windowContext);
  //     } else {
  //       // browser language not valid
  //       this.language = this.defaultLanguage;
  //     }
  //   } else {
  //     // user language valid
  //     this.language = language;
  //   }
  //   this.language = this.language.substring(0, 2);
  //   // retrieve the translation
  //   // console.log('LINGUA IMPOSTATA: ', this.language);
  //   this.getLanguageObject(this.language);
  // }

  // retrieve the language object
  // private getLanguageObject(language) {
  //   if (language === 'en') {
  //     this.translations = translations.en;
  //   } else if (language === 'it') {
  //     this.translations = translations.it;
  //   } else {
  //     // use the default language in any other case
  //     this.translations = translations.en;
  //   }
  // }

  /**
   * Translate a keyword to the language set with the method setLanguage(language)
   * @param keyword the keyword to translate
   * @returns the keyword translations
   */
  // public translateForKey(keyword: string): string {
  //   // console.log('this.translations -> keyword: ', this.translations[keyword]);
  //   return !this.translations[keyword] ? '' : this.translations[keyword];
  // }



  // public getDefaultLanguage() {
  //   return this.defaultLanguage;
  // }
}
