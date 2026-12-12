import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { AuthService } from "@/auth/auth.service";
import type { AuthedRequest } from "@/common/auth/session-user";
import { IS_PUBLIC } from "@/common/decorators/public.decorator";
import { tr } from "@/common/i18n/locale";

/**
 * Global guard: attaches the user from the Bearer token to the request. Non-@Public routes
 * require one; @Public routes (guest, register, login) just see it if present.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly auth: AuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & AuthedRequest>();
    const header = req.headers.authorization ?? "";
    const user = header.startsWith("Bearer ") ? await this.auth.authenticate(header.slice(7)) : null;
    if (user) req.user = user;
    if (user || this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    throw new UnauthorizedException(tr("กรุณาเข้าสู่ระบบ", "Please sign in"));
  }
}
