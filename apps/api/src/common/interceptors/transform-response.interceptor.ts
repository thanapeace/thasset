import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import type { Response } from "express";
import { map, type Observable } from "rxjs";
import type { ApiResponse } from "@thasset/shared";

/** Wraps every handler result as `{ data, message, statusCode, timestamp }`. */
@Injectable()
export class TransformResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(ctx: ExecutionContext, next: CallHandler<T>): Observable<ApiResponse<T>> {
    const res = ctx.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      map((data) => ({ data: data ?? (null as T), message: "Success", statusCode: res.statusCode, timestamp: new Date().toISOString() })),
    );
  }
}
