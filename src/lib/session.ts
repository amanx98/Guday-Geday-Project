/**
 * Identity for the MVP.
 *
 * There is no real auth yet: the client sends an id it generated and stored
 * locally in the `x-kn-user` header, and everything is scoped to that. Supabase
 * phone-OTP auth replaces this — the only thing that changes is how this
 * function derives the id.
 */

export const DEMO_USER_ID = "user_demo";

const ID_PATTERN = /^[a-zA-Z0-9_-]{3,40}$/;

export function userIdFrom(request: Request): string {
  const header = request.headers.get("x-kn-user");
  return header && ID_PATTERN.test(header) ? header : DEMO_USER_ID;
}
