import { HttpContextToken } from '@angular/common/http';

/**
 * Set on requests the visitor auth interceptor must leave alone (the visitor
 * session's own auth/visitor* calls). Default false.
 */
export const SKIP_VISITOR_AUTH = new HttpContextToken<boolean>(() => false);
