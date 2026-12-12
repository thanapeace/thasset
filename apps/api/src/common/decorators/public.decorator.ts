import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC = "isPublic";
/** Skip the session check (health, login, auth status). */
export const Public = () => SetMetadata(IS_PUBLIC, true);
