import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs/operators';
import { AppStorageService } from '../abstract/app-storage.service';
import { LoggerService } from '../abstract/logger.service';
import { LoggerInstance } from '../logger/loggerInstance';
import { LOCALSTORAGE_KEYS } from 'src/app/utils/constants';
import { TiledeskAuthService } from './tiledesk-auth.service';

@Injectable()
export class TiledeskRequestsService {

  // private persistence: string;
  public SERVER_BASE_URL: string;

  // private
  private URL_TILEDESK_REQUEST: string;
  private tiledeskToken: string;

  private logger: LoggerService = LoggerInstance.getInstance()
  private tiledeskAuth = inject(TiledeskAuthService, { optional: true });

  constructor(
    public http: HttpClient,
    public appStorage: AppStorageService
  ) { }

  initialize(serverBaseUrl: string, projectId: string,) {
    this.logger.debug('[TILEDESK-REQUEST-SERV] - initialize', projectId);
    this.SERVER_BASE_URL = serverBaseUrl;
    this.URL_TILEDESK_REQUEST = this.SERVER_BASE_URL + projectId +'/requests/';
  }


  /** visitor-token session: Authorization is left to the visitor auth interceptor, storage is not read. */
  private isVisitorSession(): boolean {
    return !!this.tiledeskAuth && this.tiledeskAuth.isVisitorSession();
  }

  closeSupportGroup(supportgroupid: string): Promise<string> {
    const visitor = this.isVisitorSession();
    if (!visitor) {
      this.tiledeskToken = this.appStorage.getItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN)
    }
    this.logger.debug('[TILEDESK-REQUEST-SERV] - closeSupportGroup', supportgroupid);
    const headers = new HttpHeaders(visitor ? {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    } : {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      Authorization: this.tiledeskToken,
    });
    const requestOptions = { headers: headers };
    
    const url = this.URL_TILEDESK_REQUEST + supportgroupid + '/closeg'
    return new Promise((resolve, reject) => {
      this.logger.debug('[TILEDESK-REQUEST-SERV] - closeSupportGroup URLLLL', url, requestOptions);
      this.http.put(url, null, requestOptions).subscribe((data) => {
        this.logger.debug('[TILEDESK-REQUEST-SERV] - closeSupportGroup response', data);
        resolve('closed')
      }, (error) => {
        reject(error)
      });
    });
  }

  public sendMessageToRequest(request_id: string, token: string, message: any): Promise<any> {
    const url = this.URL_TILEDESK_REQUEST + request_id + '/messages'
    this.logger.log('[TILEDESK-SERVICE] - SEND MESSAGE TO A REQUEST url ', url);
    // visitor-token session: the token passed in (captured earlier, maybe stale) is not used
    const httpOptions = {
      headers: new HttpHeaders(this.isVisitorSession() ? {
        'Content-Type': 'application/json',
      } : {
        'Content-Type': 'application/json',
        Authorization: token
      })
    };
    let body = message;
    body['preflight'] = true
    
    return this.http.post(url, body, httpOptions).toPromise().then(res => {
      this.logger.log('[TILEDESK-SERVICE] - SEND MESSAGE TO A REQUEST res ', res);
      return res
    })
  }

  public getMyRequests(): Promise<{ requests: Array<any>}> {
    const visitor = this.isVisitorSession();
    if (!visitor) {
      this.tiledeskToken = this.appStorage.getItem(LOCALSTORAGE_KEYS.TILEDESK_TOKEN)
    }
    const url = this.URL_TILEDESK_REQUEST + 'me?preflight=true'
    this.logger.log('[TILEDESK-SERVICE] - GET REQUEST url ', url);
    const httpOptions = {
      headers: new HttpHeaders(visitor ? {
        'Content-Type': 'application/json',
      } : {
        'Content-Type': 'application/json',
        Authorization: this.tiledeskToken
      })
    }
    
    return this.http.get<{ requests: Array<any>}>(url, httpOptions).toPromise()
  }
}
