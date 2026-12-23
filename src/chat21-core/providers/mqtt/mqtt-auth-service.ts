import { Injectable, ɵConsole } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';

// firebase
// import * as firebase from 'firebase/app';
// import 'firebase/messaging';
// import 'firebase/database';
// import 'firebase/auth';

// services
// import { EventsService } from '../events-service';
import { MessagingAuthService, VisitorTokenSource } from '../abstract/messagingAuth.service';
import { Chat21Service } from './chat-service';
// models
import { AppStorageService } from '../abstract/app-storage.service';
import { LoggerService } from '../abstract/logger.service';
import { LoggerInstance } from '../logger/loggerInstance';



// @Injectable({ providedIn: 'root' })
@Injectable()
export class MQTTAuthService extends MessagingAuthService {

  // BehaviorSubject
  BSAuthStateChanged: BehaviorSubject<any> = new BehaviorSubject<any>(null);
  BSSignOut: BehaviorSubject<any> = new BehaviorSubject<any>(null);

  SERVER_BASE_URL: string;

  public token: any;
  public tiledeskToken: any;
  public user: any;
  private currentUser: any;

  // private
  private URL_TILEDESK_CREATE_CUSTOM_TOKEN: string;

  private logger: LoggerService = LoggerInstance.getInstance()
  /** keycloak: bumped by every visitor connect, switch and cancel; only the latest connect completes */
  private visitorConnectSeq = 0;
  
  constructor(
    public http: HttpClient,
    public chat21Service: Chat21Service,
    public appStorage: AppStorageService
  ) {
    super();
  }

  /**
   *
   */
  initialize() {
    this.SERVER_BASE_URL = this.getBaseUrl();
    this.URL_TILEDESK_CREATE_CUSTOM_TOKEN = this.SERVER_BASE_URL + 'chat21/native/auth/createCustomToken';
    this.logger.log('[MQTTAuthService] initialize ');
    // this.checkIsAuth();
    this.onAuthStateChanged();
  }

  // logout(callback) {
  logout(): Promise<boolean> {
    this.logger.log("[MQTTAuthService] logout: closing mqtt connection...");
    return new Promise((resolve, reject) => {
      this.chat21Service.chatClient.close(() => {
        // remove
        // this.appStorage.removeItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN);
        // this.appStorage.removeItem(LOCALSTORAGE_KEYS.CURRENT_USER);
        this.currentUser = null;
        this.logger.debug("[MQTTAuthService] logout: mqtt connection closed. user removed. OK");
        this.BSSignOut.next(true);
        this.BSAuthStateChanged.next('offline');
        resolve(true)
        // if (callback) {
        //   callback();
        // }
      });
    });
  }

  /**
   *
   */
  getUser(): any {
    return this.currentUser;
  }

z

  /** */
  getToken(): string {
    this.logger.debug('[MQTTAuthService]::getToken');
    return this.token;
  }

  /**
   */
  onAuthStateChanged() {
    this.logger.debug('UserService::onAuthStateChanged');
    // if (this.appStorage.getItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN) == null) {
    //   this.currentUser = null;
      this.BSAuthStateChanged.next('offline');
    // }
    // const that = this;
    this.logger.debug("STORAGE CHANGED: added listner")
    // window.addEventListener('storage', (e) => {
    //   console.log('STORAGE CHANGED:', e.key);
    //   if (this.appStorage.getItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN) == null && this.appStorage.getItem(LOCALSTORAGE_KEYS.CURRENT_USER) == null) {
    //     console.log('STORAGE CHANGED: CASO TOKEN NULL');
    //     this.currentUser = null;
    //     // that.logout(() => {
    //     //   that.BSAuthStateChanged.next('offline');
    //     // });
    //     this.logout();
    //   }
    //   else if (this.currentUser == null && this.appStorage.getItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN) != null && this.appStorage.getItem(LOCALSTORAGE_KEYS.CURRENT_USER) != null) {
    //     console.log('STORAGE CHANGED: CASO LOGGED OUTSIDE');
    //     this.currentUser = JSON.parse(this.appStorage.getItem(LOCALSTORAGE_KEYS.CURRENT_USER));
    //     const tiledeskToken = this.appStorage.getItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN);
    //     this.connectWithCustomToken(tiledeskToken);
    //   }
    // }, false);

  }

  createCustomToken(tiledeskToken: any): void {
    if (this.BSMessagingUnavailable.getValue()) {
      // the server retired createCustomToken (keycloak mode): no retry loop
      this.logger.warn('[MQTTAuthService] createCustomToken skipped: live messages unavailable');
      return;
    }
    this.connectWithCustomToken(tiledeskToken)
  }

  /**
   * New visitor uid: close the MQTT client of the old uid (no BSSignOut), then connect as the new one.
   * dual / keycloak (visitor given): with the new visitor's token; legacy (no visitor): createCustomToken as today.
   */
  switchIdentity(tiledeskToken: string, visitor?: VisitorTokenSource): void {
    if (this.BSMessagingUnavailable.getValue()) {
      return;
    }
    if (visitor) {
      this.switchVisitorIdentity(visitor);
      return;
    }
    const client = this.chat21Service.chatClient;
    if (client && client.topic_inbox) {
      this.logger.debug('[MQTTAuthService] switchIdentity: closing the connection of the previous uid');
      client.close(() => {
        this.currentUser = null;
        this.createCustomToken(tiledeskToken);
      });
      return;
    }
    this.createCustomToken(tiledeskToken);
  }

  /**
   * dual / keycloak: MQTT on the visitor token, no createCustomToken. Credentials are {userid: visitorId,
   * token: raw visitor JWT}; the client gets a provider of fresh raw tokens (it reconnects with a
   * new one before exp and after every close) and goes 'online' as today. A connect superseded
   * meanwhile (switch, cancel, newer connect) never completes.
   */
  connectWithVisitorToken(visitor: VisitorTokenSource): Promise<void> {
    const seq = ++this.visitorConnectSeq;
    if (this.BSMessagingUnavailable.getValue()) {
      this.logger.warn('[MQTTAuthService] connectWithVisitorToken skipped: live messages unavailable');
      return Promise.resolve();
    }
    const provider = () => visitor.token().then(rawJwt);
    return provider().then((token) => {
      if (seq !== this.visitorConnectSeq) {
        this.logger.debug('[MQTTAuthService] connectWithVisitorToken: superseded, not connecting');
        return;
      }
      this.chat21Service.chatClient.setTokenProvider(provider);
      // registered before connecting: a broker refusing the very first CONNECT (e.g. started without
      // the realm keys) reports 'refused' with no connect before it, and the notice must still show
      this.onDisconnectMQTT();
      this.connectMQTT({ userid: visitor.visitorId, token: token }, false);
    }).catch((error) => {
      // never log the error object (request details): its code only
      this.logger.warn('[MQTTAuthService] connectWithVisitorToken: no visitor token', error && error.code);
    });
  }

  /** dual / keycloak: a pending visitor connect never completes; a client not online (or dropped) stops reconnecting. */
  cancelVisitorConnect(): void {
    this.visitorConnectSeq++;
    const client = this.chat21Service.chatClient;
    if (client && (!client.topic_inbox || !client.connected)) {
      // not online, or dropped and reconnecting: close() cancels its pending reconnect / refresh, so it
      // never asks the provider again (an online client is logged out by the caller)
      client.close();
    }
  }

  /** dual / keycloak: close the old visitor's connection (cancels its pending reconnect), then connect the new one. */
  private switchVisitorIdentity(visitor: VisitorTokenSource): void {
    this.visitorConnectSeq++;
    const client = this.chat21Service.chatClient;
    if (client && client.topic_inbox) {
      this.logger.debug('[MQTTAuthService] switchIdentity: closing the connection of the previous visitor');
      client.close(() => {
        this.currentUser = null;
        this.connectWithVisitorToken(visitor);
      });
      return;
    }
    if (client) {
      client.close();
    }
    this.connectWithVisitorToken(visitor);
  }

  // createCustomToken(tiledeskToken: any): void {
  //   const headers = new HttpHeaders({
  //     'Content-type': 'application/json',
  //     Authorization: tiledeskToken
  //   });
  //   const responseType = 'text';
  //   const postData = {};
  //   const that = this;
  //   this.http.post(this.URL_TILEDESK_CREATE_CUSTOM_TOKEN, postData, { headers, responseType})
  //   .subscribe(data =>  {
  //     that.getCustomToken(data);
  //   }, error => {
  //     console.log(error);
  //   });
  // }

  // ********************* NATIVE AUTH (NO TILEDESK) ********************* //
  // private signinMQTT(url: string, username: string, password: string) {
  //   console.log("signinMQTT...")
  //   const httpHeaders = new HttpHeaders();
  //   httpHeaders.append('Accept', 'application/json');
  //   httpHeaders.append('Content-Type', 'application/json' );
  //   const requestOptions = { headers: httpHeaders };
  //   const postData = {
  //     username: username,
  //     password: password
  //   };
  //   const that = this;
  //   this.http.post(url, postData, requestOptions)
  //     .subscribe(data => {
  //       console.log("native auth data:", JSON.stringify(data));
  //       if (data['token'] && data['userid']) {
  //         this.appStorage.setItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN, data['token']);
  //         this.tiledeskToken = data['token'];
  //         data['_id'] = data['userid'];
  //         this.createCompleteUser(data);
  //         that.connectMQTT(data);
  //         // that.firebaseCreateCustomToken(tiledeskToken);
  //       }
  //     }, error => {
  //       console.log(error);
  //     });
  // }

  /**
   * @param tiledeskToken
   */
  // signInWithCustomToken(tiledeskToken: string): Promise<any>{
  //   const headers = new HttpHeaders({
  //     'Content-type': 'application/json',
  //     Authorization: tiledeskToken
  //   });
  //   const requestOptions = { headers: headers };
  //   // const that = this;
  //   return new Promise((resolve, reject)=> {
  //     this.http.post(this.URL_TILEDESK_SIGNIN_WITH_CUSTOM_TOKEN, null, requestOptions).subscribe((data) => {
  //       if (data['success'] && data['token']) {
  //         this.tiledeskToken = data['token'];
  //         // this.createCompleteUser(data['user']);
  //         this.appStorage.setItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN, this.tiledeskToken);
  //         this.connectWithCustomToken(this.tiledeskToken);
  //         resolve(this.currentUser)
  //       }
  //     }, (error) => {
  //       console.log(error);
  //       reject(error)
  //     });
  //   });
  // }



  // private signIn(url: string, emailVal: string, pswVal: string) {
  //   const httpHeaders = new HttpHeaders();
  //   httpHeaders.append('Accept', 'application/json');
  //   httpHeaders.append('Content-Type', 'application/json' );
  //   const requestOptions = { headers: httpHeaders };
  //   const postData = {
  //     email: emailVal,
  //     password: pswVal
  //   };
  //   // const that = this;
  //   this.http.post(url, postData, requestOptions)
  //     .subscribe(data => {
  //       console.log("data:", JSON.stringify(data));
  //       if (data['success'] && data['token']) {
  //         this.tiledeskToken = data['token'];
  //         this.createCompleteUser(data['user']);
  //         this.appStorage.setItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN, this.tiledeskToken);
  //         this.connectWithCustomToken(this.tiledeskToken);
  //         // that.firebaseCreateCustomToken(tiledeskToken);
  //       }
  //     }, error => {
  //       console.log(error);
  //     });
  // }

  // private createCustomToken(tiledeskToken: string) {
  //   const headers = new HttpHeaders({
  //     'Content-type': 'application/json',
  //     Authorization: tiledeskToken
  //   });
  //   const responseType = 'text';
  //   const postData = {};
  //   const that = this;
  //   this.http.post(this.URL_TILEDESK_CREATE_CUSTOM_TOKEN, postData, { headers, responseType})
  //   .subscribe(data =>  {
  //     that.getCustomToken(data);
  //   }, error => {
  //     console.log(error);
  //   });
  // }

  private connectWithCustomToken(tiledeskToken: string): any {
    const headers = new HttpHeaders({
      'Content-type': 'application/json',
      Authorization: tiledeskToken
    });
    const responseType = 'text';
    const postData = {};
    // const that = this;
    this.http.post(this.URL_TILEDESK_CREATE_CUSTOM_TOKEN, postData, { headers, responseType})
    .subscribe(data =>  {
      // never log the response: it carries the Chat21 token
      this.logger.debug("[MQTTAuthService] connectWithCustomToken: token received")
      const result = JSON.parse(data);
      this.connectMQTT(result);
    }, error => {
      if (error instanceof HttpErrorResponse && error.status === 410) {
        // the server no longer mints Chat21 tokens (keycloak server, widget config not keycloak): fallback notice
        this.logger.warn('[MQTTAuthService] createCustomToken retired (410): live messages unavailable');
        this.BSMessagingUnavailable.next(true);
        return;
      }
      this.logger.error(error);
    });
  }

  /** registerOnDisconnect false: the caller registered the close callback before connecting (visitor tokens). */
  connectMQTT(credentials: any, registerOnDisconnect = true): any {
    this.logger.debug('[MQTTAuthService] connectMQTT: userid', credentials && credentials.userid);
    const userid = credentials.userid;
    this.chat21Service.chatClient.connect(userid, credentials.token, () => {
      this.logger.debug('[MQTTAuthService] connectMQTT: Chat connected');
      this.BSAuthStateChanged.next('online');
      if (registerOnDisconnect) {
        this.onDisconnectMQTT();
      }
    });
  }

  onDisconnectMQTT(): any{
    this.chat21Service.chatClient.onDisconnect((state)=> {
      this.logger.debug('[MQTTAuthService] onDisconnect --> ', state)
      if (state === 'refused') {
        // keycloak: the broker refused the token's scope 3 times in a row; the client stopped
        this.logger.warn('[MQTTAuthService] MQTT refused the visitor token: live messages unavailable');
        this.BSMessagingUnavailable.next(true);
        return;
      }
      this.BSAuthStateChanged.next('close');
    })
  }

  // /**
  //  * createCompleteUser
  //  * @param user
  //  */
  // private createCompleteUser(user: any) {
  //   const member = new UserModel(user._id);
  //   try {
  //     const uid = user._id;
  //     const firstname = user.firstname ? user.firstname : '';
  //     const lastname = user.lastname ? user.lastname : '';
  //     const email = user.email ? user.email : '';
  //     const fullname = ( firstname + ' ' + lastname ).trim();
  //     const avatar = avatarPlaceholder(fullname);
  //     const color = getColorBck(fullname);
  //     //TODO-GAB
  //     // const imageurl = this.imageRepo.getImageThumb(uid);

  //     member.uid = uid;
  //     member.email = email;
  //     member.firstname = firstname;
  //     member.lastname = lastname;
  //     member.fullname = fullname;
  //     //TODO-GAB
  //     // member.imageurl = imageurl;
  //     member.avatar = avatar;
  //     member.color = color;
  //     console.log('createCompleteUser: ', member);
  //   } catch (err) {
  //     console.log('createCompleteUser error:' + err);
  //   }
  //   console.log('createCompleteUser: ', member);
  //   this.currentUser = member;
  //   // salvo nel local storage e sollevo l'evento
  //   this.appStorage.setItem(LOCALSTORAGE_KEYS.CURRENT_USER, JSON.stringify(this.currentUser));
  // }

}

/** "Bearer <jwt>" → "<jwt>" (MQTT password = the raw JWT). */
function rawJwt(token: string): string {
  return typeof token === 'string' && token.startsWith('Bearer ') ? token.slice('Bearer '.length) : token;
}
