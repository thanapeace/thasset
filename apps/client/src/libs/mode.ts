import "server-only";

/** GUEST_ONLY=true (runtime env, same as the API's): no accounts, so no sign-in / sign-up anywhere. */
export function guestOnly(): boolean {
  return process.env.GUEST_ONLY === "true";
}

/** ADMIN_ONLY_LOGIN=true (same as the API's): no sign-up; only admins sign in, at /login. */
export function adminOnlyLogin(): boolean {
  return process.env.ADMIN_ONLY_LOGIN === "true";
}

/** Whether visitors may create an account. */
export function canSignUp(): boolean {
  return !guestOnly() && !adminOnlyLogin();
}
