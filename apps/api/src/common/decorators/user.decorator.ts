import { createParamDecorator, type ExecutionContext, UnauthorizedException } from "@nestjs/common";
import type { AuthedRequest, SessionUser } from "@/common/auth/session-user";
import { tr } from "@/common/i18n/locale";

function userOf(ctx: ExecutionContext): SessionUser | undefined {
  return ctx.switchToHttp().getRequest<AuthedRequest>().user;
}

/** The signed-in user (required). */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): SessionUser => {
  const u = userOf(ctx);
  if (!u) throw new UnauthorizedException(tr("กรุณาเข้าสู่ระบบ", "Please sign in"));
  return u;
});

/** The signed-in user's id: every per-user query is scoped by it. */
export const Uid = createParamDecorator((_: unknown, ctx: ExecutionContext): number => {
  const u = userOf(ctx);
  if (!u) throw new UnauthorizedException(tr("กรุณาเข้าสู่ระบบ", "Please sign in"));
  return u.id;
});

/** On @Public routes: the user if a valid token was sent, else undefined. */
export const OptionalUser = createParamDecorator((_: unknown, ctx: ExecutionContext): SessionUser | undefined => userOf(ctx));
