import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { AuthProviders, GoogleSignIn, LoginResponse, Me } from "@thasset/shared";
import type { SessionUser } from "@/common/auth/session-user";
import { Public } from "@/common/decorators/public.decorator";
import { CurrentUser, OptionalUser } from "@/common/decorators/user.decorator";
import { AuthService } from "./auth.service";
import { env } from "@/common/configs/configuration";

/** GUEST_ONLY deployments have no accounts: refuse anything that creates or signs in to one. */
function assertAccounts() {
  if (env.guestOnly) throw new ForbiddenException("Accounts are turned off on this server (guest-only mode)");
}

/** No new accounts: guest-only, or admin-only sign-in. */
function assertSignUp() {
  assertAccounts();
  if (env.adminOnlyLogin) throw new ForbiddenException("Sign-up is turned off on this server");
}

const text = (v: unknown) => (typeof v === "string" ? v : "");

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get("me")
  me(@CurrentUser() user: SessionUser): Me {
    return this.auth.me(user);
  }

  /** Start without signing up: a guest account whose token the browser keeps. */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60 * 60_000 } })
  @Post("guest")
  @HttpCode(200)
  guest(): Promise<LoginResponse> {
    return this.auth.createGuest();
  }

  /** Body { username, password }. Sent with a guest's token, the guest's data is kept. */
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  @Post("register")
  @HttpCode(200)
  register(@OptionalUser() user: SessionUser | undefined, @Body() body: { username?: unknown; password?: unknown }): Promise<LoginResponse> {
    assertSignUp();
    return this.auth.register(user, text(body?.username), text(body?.password));
  }

  /** Sign-in options for the login page (Google client id is public). */
  @Public()
  @Get("providers")
  providers(): Promise<AuthProviders> {
    return this.auth.providers();
  }

  /** Body GoogleSignIn. With a session, links Google to it (a guest keeps their data). */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 5 * 60_000 } })
  @Post("google")
  @HttpCode(200)
  google(@OptionalUser() user: SessionUser | undefined, @Body() body: Partial<Record<keyof GoogleSignIn, unknown>>): Promise<LoginResponse> {
    assertAccounts();
    return this.auth.googleSignIn(user, {
      code: text(body?.code), redirectUri: text(body?.redirectUri), codeVerifier: text(body?.codeVerifier), nonce: text(body?.nonce),
    });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 5 * 60_000 } })
  @Post("login")
  @HttpCode(200)
  login(@Body() body: { username?: unknown; password?: unknown }): Promise<LoginResponse> {
    assertAccounts();
    return this.auth.login(text(body?.username), text(body?.password));
  }

  /** Body { current, password }. Returns a fresh token; other sessions are signed out. */
  @Throttle({ default: { limit: 10, ttl: 5 * 60_000 } })
  @Post("password")
  @HttpCode(200)
  changePassword(@CurrentUser() user: SessionUser, @Body() body: { current?: unknown; password?: unknown }): Promise<LoginResponse> {
    assertAccounts();
    return this.auth.changePassword(user, text(body?.current), text(body?.password));
  }

  /** Delete the account and all its data. Body { password } (not needed for a guest). */
  @Throttle({ default: { limit: 10, ttl: 5 * 60_000 } })
  @Delete("account")
  async deleteAccount(@CurrentUser() user: SessionUser, @Body() body: { password?: unknown }) {
    await this.auth.deleteAccount(user, text(body?.password));
  }
}
