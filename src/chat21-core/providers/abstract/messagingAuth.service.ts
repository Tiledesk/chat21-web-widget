import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';


// @Injectable({
//   providedIn: 'root'
// })
@Injectable()
export abstract class MessagingAuthService {

  // BehaviorSubject
  abstract BSAuthStateChanged: BehaviorSubject<any>;
  abstract BSSignOut: BehaviorSubject<any>;
  /** true when the server refuses to mint Chat21 tokens (410 in keycloak mode): live messages are unavailable. */
  BSMessagingUnavailable: BehaviorSubject<boolean> = new BehaviorSubject<boolean>(false);

  // params
  public DEFAULT_PERSISTENCE: string = 'NONE';
  public DEFAULT_URL: string = 'https://api.tiledesk.com/v2/auth/';

  private persistence;
  private baseUrl;

  public setPersistence(persistence): void {
    this.persistence = persistence;
  }

  public getPersistence(): string {
    if (this.persistence) {
      return this.persistence;
    } else {
      return this.DEFAULT_PERSISTENCE;
    }
  }

  public setBaseUrl(baseUrl): void {
    this.baseUrl = baseUrl;
  }
  public getBaseUrl(): string {
    if (this.baseUrl) {
      return this.baseUrl;
    } else {
      return this.DEFAULT_URL;
    }
  }

  // functions
  abstract initialize(): void;
  abstract getToken(): string;
  abstract createCustomToken(tiledeskToken): void;
  abstract logout(): Promise<boolean>;

  /**
   * The visitor identity changed inside the session: get a Chat21 token for the new uid.
   * Engines with a live connection override this to drop the old one first (no sign-out event).
   */
  switchIdentity(tiledeskToken: string): void {
    this.createCustomToken(tiledeskToken);
  }

}
