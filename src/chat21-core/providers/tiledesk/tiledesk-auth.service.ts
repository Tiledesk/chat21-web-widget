import { LoggerService } from '../../providers/abstract/logger.service';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, Injector } from '@angular/core';
import { UserModel } from '../../models/user';
import { avatarPlaceholder, getColorBck } from '../../utils/utils-user';
import { AppStorageService } from '../abstract/app-storage.service';
import { LoggerInstance } from '../logger/loggerInstance';
import { clearStoredRecipientId } from '../../utils/recipient-id-storage';
import { LOCALSTORAGE_KEYS } from '../../../app/utils/constants';
import { isVisitorTokenMode, WidgetAuthMode } from './auth-mode';
import { isVisitorSessionOver, VISITOR_CREDENTIAL_KEY, VisitorSession, VisitorSessionEnded, VisitorSessionService } from './visitor-session.service';
// @Injectable({ providedIn: 'root' })
@Injectable()
export class TiledeskAuthService {

  // private persistence: string;
  public SERVER_BASE_URL: string;

  // private
  private URL_TILEDESK_SIGNIN: string;
  private URL_TILEDESK_SIGNIN_ANONYMOUSLY: string;
  private URL_TILEDESK_SIGNIN_WITH_CUSTOM_TOKEN: string;

  private tiledeskToken: string;
  private currentUser: UserModel;
  private logger: LoggerService = LoggerInstance.getInstance()

  /** widget-config.json authMode; dual / keycloak run sign-in on Keycloak visitor tokens. */
  private authMode: WidgetAuthMode = 'legacy';
  private projectId: string;
  /** true while the current session runs on legacy JWTs (legacy mode; never for a visitor in dual / keycloak). */
  private legacySession = true;
  private visitorTokenUnsubscribe: (() => void) | null = null;
  private tokenListeners = new Set<(token: string | null) => void>();
  private identityListeners = new Set<(bearer: string) => void>();
  /** explicit sign-in flows in progress: their identity is handled by the caller, not reported */
  private signingIn = 0;

  constructor(
    public http: HttpClient,
    public appStorage: AppStorageService,
    private injector?: Injector
  ) { }


  initialize(serverBaseUrl: string, authMode: WidgetAuthMode = 'legacy', projectId?: string) {
    this.logger.log('[TILEDESK-AUTH-SERV] - initialize serverBaseUrl', serverBaseUrl, 'authMode', authMode);
    this.SERVER_BASE_URL = serverBaseUrl;
    this.URL_TILEDESK_SIGNIN = this.SERVER_BASE_URL + 'auth/signin';
    this.URL_TILEDESK_SIGNIN_ANONYMOUSLY = this.SERVER_BASE_URL + 'auth/signinAnonymously'
    this.URL_TILEDESK_SIGNIN_WITH_CUSTOM_TOKEN = this.SERVER_BASE_URL + 'auth/signinWithCustomToken';
    this.authMode = authMode;
    this.projectId = projectId;
    this.legacySession = !isVisitorTokenMode(authMode);
  }

  /** true when widget-config says dual / keycloak. */
  isVisitorTokenMode(): boolean {
    return isVisitorTokenMode(this.authMode);
  }

  /** true when the current session runs on Keycloak visitor tokens. */
  isVisitorSession(): boolean {
    return !this.legacySession;
  }

  /**
   * A stored legacy guest token is never resumed in visitor-token modes (Part B: dual retires
   * signinAnonymously, the visitor starts on Keycloak tokens). dual drops it from storage, so a
   * customer page that had a legacy guest gets a new Keycloak visitor; keycloak never reads it;
   * legacy mode does not use this (its own path reads the token). Always null.
   */
  storedLegacyToken(): string | null {
    if (this.authMode === 'dual') {
      this.appStorage.removeItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN);
    }
    return null;
  }

  /** Called with every new visitor token (memory only), and with null when the visitor session ends. */
  onTokenChange(cb: (token: string | null) => void): () => void {
    this.tokenListeners.add(cb);
    return () => { this.tokenListeners.delete(cb); };
  }

  /**
   * Called when the visitor identity changes inside the session (a renew 401 that issued a new
   * anonymous visitor, a re-exchange with another visitorId), with the new bearer. currentUser is
   * already the new visitor. Not called for a normal renew, nor for explicit sign-ins.
   */
  onIdentityChange(cb: (bearer: string) => void): () => void {
    this.identityListeners.add(cb);
    return () => { this.identityListeners.delete(cb); };
  }

  /** A token for the next call: in a visitor session renewed first when close to expiry. */
  freshToken(): Promise<string> {
    if (this.legacySession) {
      return Promise.resolve(this.tiledeskToken);
    }
    return this.visitor().token();
  }

  /**
   * Visitor session only: renew now. identityChanged is true when the session now belongs to
   * another visitor (an anonymous visitor whose credential was refused gets a new one).
   */
  async renewVisitorSession(): Promise<{ bearer: string, identityChanged: boolean }> {
    const visitor = this.visitor();
    // read before the renew: an identity change is applied (and reported) by the onToken listener
    const previousUid = this.currentUser ? this.currentUser.uid : null;
    const bearer = await visitor.renewNow();
    const current = visitor.current();
    const identityChanged = !!current && current.visitorId !== previousUid;
    if (current) {
      this.applyVisitorSession(current);
    }
    return { bearer, identityChanged };
  }


  /**
   * @param email
   * @param password
   */
  signInWithEmailAndPassword(email: string, password: string): Promise<string> {
    this.logger.debug('[TILEDESK-AUTH]-SERV] - signInWithEmailAndPassword', email, password);
    const httpHeaders = new HttpHeaders();

    httpHeaders.append('Accept', 'application/json');
    httpHeaders.append('Content-Type', 'application/json');
    const requestOptions = { headers: httpHeaders };
    const postData = {
      email: email,
      password: password
    };
    const that = this;
    return new Promise((resolve, reject) => {
      this.http.post(this.URL_TILEDESK_SIGNIN, postData, requestOptions).subscribe((data) => {
        if (data['success'] && data['token']) {
          that.tiledeskToken = data['token'];
          that.createCompleteUser(data['user']);
          that.appStorage.setItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN, that.tiledeskToken);
          resolve(that.tiledeskToken)
        }
      }, (error) => {
        reject(error)
      });
    });
  }


  /**
   * @param projectID
   */
  signInAnonymously(projectID: string): Promise<any> {
    this.logger.debug('[TILEDESK-AUTH] - signInAnonymously - projectID', projectID);
    if (this.isVisitorTokenMode()) {
      // resume the stored visitor (renew) or issue a new anonymous visitor; a transient failure of
      // that first renew waits for the session's scheduled retry, so the sign-in still completes
      return this.startVisitorSession(() => this.visitor().start(projectID)
        .catch((error) => this.awaitScheduledRetry(error))).then(() => this.tiledeskToken);
    }
    const httpHeaders = new HttpHeaders();

    httpHeaders.append('Accept', 'application/json');
    httpHeaders.append('Content-Type', 'application/json');
    const requestOptions = { headers: httpHeaders };
    const postData = {
      id_project: projectID
    };
    const that = this;
    return new Promise((resolve, reject) => {
      this.http.post(this.URL_TILEDESK_SIGNIN_ANONYMOUSLY, postData, requestOptions).subscribe((data) => {
        if (data['success'] && data['token']) {
          that.tiledeskToken = data['token'];
          that.createCompleteUser(data['user']);
          that.appStorage.setItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN, that.tiledeskToken);
          resolve(that.tiledeskToken)
        } else {
          reject(new Error('signinAnonymously: no token in the response'))
        }
      }, (error) => {
        reject(error)
      });
    })

  }

  /**
   * @param tiledeskToken
   */
  signInWithCustomToken(tiledeskToken: string): Promise<any> {
    if (this.isVisitorTokenMode()) {
      return this.exchangeCustomerToken(tiledeskToken);
    }
    return this.signInWithLegacyToken(tiledeskToken);
  }

  /** today's auth/signinWithCustomToken (legacy mode, and a stored legacy guest token in dual). */
  signInWithLegacyToken(tiledeskToken: string): Promise<any> {
    this.legacySession = true;
    const headers = new HttpHeaders({
      'Content-type': 'application/json',
      Authorization: tiledeskToken
    });
    const requestOptions = { headers: headers };
    const that = this;
    return new Promise((resolve, reject) => {
      this.http.post(this.URL_TILEDESK_SIGNIN_WITH_CUSTOM_TOKEN, null, requestOptions).subscribe((data) => {
        if (data['success'] && data['token']) {
          that.tiledeskToken = data['token'];
          that.createCompleteUser(data['user']);
          this.checkAndSetInStorageTiledeskToken(that.tiledeskToken)
          resolve(this.currentUser)
        }
      }, (error) => {
        if(error.status === 401){
          this.logOut()
        }
        reject(error)
        
        
      });
    });
  }

  logOut(){
    this.logger.debug('[TILEDESK-AUTH] logOut()');
    if (!this.legacySession) {
      // visitor session: end it (removes visitorCredential / visitorId); legacy keys are not touched
      this.visitor().end();
      clearStoredRecipientId(this.appStorage);
      this.setCurrentUser(null);
      this.setTiledeskToken(null);
      return;
    }
    this.appStorage.removeItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN);
    this.appStorage.removeItem(LOCALSTORAGE_KEYS.CURRENT_USER);
    clearStoredRecipientId(this.appStorage);
    this.setCurrentUser(null);
    this.setTiledeskToken(null);
  }


  /**
   * createCompleteUser
   * @param user
   */
  private createCompleteUser(user: any) {
    const member = new UserModel(user._id);
    try {
      const uid = user._id;
      const firstname = user.firstname ? user.firstname : '';
      const lastname = user.lastname ? user.lastname : '';
      const email = user.email ? user.email : '';
      const fullname = (firstname + ' ' + lastname).trim();
      const avatar = avatarPlaceholder(fullname);
      const color = getColorBck(fullname);

      member.uid = uid;
      member.email = email;
      member.firstname = firstname;
      member.lastname = lastname;
      member.fullname = fullname;
      member.avatar = avatar;
      member.color = color;
      this.currentUser = member; 
      this.logger.debug('[TILEDESK-AUTH] - createCompleteUser member ', member)
      this.appStorage.setItem(LOCALSTORAGE_KEYS.CURRENT_USER, JSON.stringify(this.currentUser));
    } catch (err) {
      this.logger.error('[TILEDESK-AUTH]- createCompleteUser ERR ', err) 
    }
    
  }

  private checkAndSetInStorageTiledeskToken(tiledeskToken) {
    this.logger.log('[TILEDESK-AUTH] - checkAndSetInStorageTiledeskToken tiledeskToken from request', tiledeskToken)
    const storedTiledeskToken = this.appStorage.getItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN);
    this.logger.log('[TILEDESK-AUTH] - checkAndSetInStorageTiledeskToken storedTiledeskToken ', storedTiledeskToken)
    if (!storedTiledeskToken) {
      this.logger.log('[TILEDESK-AUTH] - checkAndSetInStorageTiledeskToken TOKEN DOES NOT EXIST - RUN SET ')
      this.appStorage.setItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN, tiledeskToken);
    } else if (storedTiledeskToken && storedTiledeskToken !== tiledeskToken) {
      this.logger.log('[TILEDESK-AUTH] - checkAndSetInStorageTiledeskToken STORED-TOKEN EXIST BUT IS != FROM TOKEN - RUN SET ')
      this.appStorage.setItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN, tiledeskToken);
    } else if (storedTiledeskToken && storedTiledeskToken === tiledeskToken) {
      this.logger.log('[TILEDESK-AUTH] - checkAndSetInStorageTiledeskToken STORED-TOKEN EXIST AND IS = TO TOKEN ')
    }
  }


  getCurrentUser(): UserModel {
    return this.currentUser;
  }
  setCurrentUser(user: UserModel) {
    this.currentUser = user;
  }
  getTiledeskToken(): string {
    if (!this.legacySession) {
      return this.visitor().tokenSync();
    }
    return this.tiledeskToken;
  }

  // ---------- visitor tokens (dual / keycloak) ---------- //

  private visitor(): VisitorSessionService {
    return this.injector.get(VisitorSessionService);
  }

  private exchangeCustomerToken(customerJwt: string): Promise<UserModel> {
    const projectId = this.projectId;
    return this.startVisitorSession(() => this.visitor().exchange(projectId, customerJwt))
      .then(() => this.currentUser)
      .catch((error) => {
        // never log the customer JWT: the error code only
        this.logger.warn('[TILEDESK-AUTH] signInWithCustomToken: visitor exchange failed', error && error.code);
        if (isVisitorSessionOver(error)) {
          this.logOut();
        }
        return Promise.reject(error);
      });
  }

  private startVisitorSession(run: () => Promise<VisitorSession>): Promise<VisitorSession> {
    this.legacySession = false;
    const visitor = this.visitor();
    if (!this.visitorTokenUnsubscribe) {
      this.visitorTokenUnsubscribe = visitor.onToken((bearer) => {
        if (this.legacySession) {
          return;
        }
        this.tiledeskToken = bearer;
        const identityChanged = this.checkIdentityChange(bearer);
        this.tokenListeners.forEach(cb => {
          try { cb(bearer); } catch (e) { this.logger.error('[TILEDESK-AUTH] token listener failed'); }
        });
        if (identityChanged) {
          this.logger.warn('[TILEDESK-AUTH] visitor identity changed inside the session');
          this.identityListeners.forEach(cb => {
            try { cb(bearer); } catch (e) { this.logger.error('[TILEDESK-AUTH] identity listener failed'); }
          });
        }
      });
    }
    this.signingIn++;
    return run().then((session) => {
      this.applyVisitorSession(session);
      return session;
    }).finally(() => {
      this.signingIn--;
    });
  }

  /**
   * start() failed transiently (409 → 409, 429 / 503 / network) and the session scheduled a backoff
   * retry: wait for that attempt and resolve with the session it yields. Each
   * further transient failure waits for the next attempt. Anything else (refused, ended, replaced by
   * logout / exchange / project switch, no retry scheduled) rejects: the caller does not complete.
   */
  private async awaitScheduledRetry(error: any): Promise<VisitorSession> {
    const visitor = this.visitor();
    let last = error;
    while (last && last.code === 'visitor_unavailable' && visitor.isRetryScheduled()) {
      this.logger.warn('[TILEDESK-AUTH] visitor sign-in waits for the scheduled retry');
      try {
        await visitor.waitForRetry();
        const current = visitor.current();
        if (current) {
          return current;
        }
        last = new VisitorSessionEnded();
      } catch (e) {
        last = e;
      }
    }
    return Promise.reject(last);
  }

  /** true (and currentUser switched) when a new token belongs to another visitor than the signed-in one */
  private checkIdentityChange(bearer: string | null): boolean {
    if (!bearer || this.signingIn > 0 || !this.currentUser) {
      return false;
    }
    const current = this.visitor().current();
    if (!current || current.visitorId === this.currentUser.uid) {
      return false;
    }
    this.applyVisitorSession(current);
    return true;
  }

  /** The visitor's UserModel: id = visitorId. Neither the token nor the user is stored. */
  private applyVisitorSession(session: VisitorSession) {
    this.tiledeskToken = session.bearer;
    if (this.currentUser && this.currentUser.uid === session.visitorId) {
      return;
    }
    const member = new UserModel(session.visitorId);
    member.uid = session.visitorId;
    member.email = '';
    member.firstname = '';
    member.lastname = '';
    member.fullname = '';
    member.avatar = avatarPlaceholder('');
    member.color = getColorBck('');
    this.currentUser = member;
  }

  setTiledeskToken(token: string) {
    this.tiledeskToken = token
  }

}
