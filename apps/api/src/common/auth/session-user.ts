/** The signed-in user, attached to the request by SessionGuard. */
export interface SessionUser {
  id: number;
  username: string | null;
  email: string | null;
  isAdmin: boolean;
  /** no username and no Google account: the browser holds the only key */
  isGuest: boolean;
  hasPassword: boolean;
  google: boolean;
}

export type AuthedRequest = { user?: SessionUser };
