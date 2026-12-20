import "./timezone";
import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "@/app.module";
import { env } from "@/common/configs/configuration";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // 4mb: a backup restored through POST /v1/import (Vercel caps a request at 4.5 MB)
  app.useBodyParser("json", { limit: "4mb" });
  app.disable("x-powered-by");
  // Only the Next.js server (same host / compose network) calls the API; trust its X-Forwarded-For
  // so rate limits apply per visitor rather than to the client server's single address.
  app.set("trust proxy", "loopback, linklocal, uniquelocal");
  app.setGlobalPrefix("v1", { exclude: ["health"] });
  app.enableShutdownHooks();

  // docs at /swagger; not on Vercel, where the API is internal and its UI files aren't in the bundle
  if (!process.env.VERCEL) {
    const doc = new DocumentBuilder()
      .setTitle("thasset API")
      .setDescription("Personal finance REST API. Every /v1 route needs `Authorization: Bearer <token>` from POST /v1/auth/login, /register or /guest.")
      .setVersion("1.0")
      .addBearerAuth()
      .build();
    SwaggerModule.setup("swagger", app, SwaggerModule.createDocument(app, doc));
  }

  await app.listen(env.port, env.host);
  new Logger("Bootstrap").log(`API running on http://${env.host}:${env.port} (docs: /swagger)`);
}

void bootstrap();
