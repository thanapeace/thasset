import { Module } from "@nestjs/common";
import { ExportController } from "./export.controller";
import { ImportController } from "./import.controller";
import { ImportService } from "./import.service";

@Module({ controllers: [ExportController, ImportController], providers: [ImportService] })
export class ExportModule {}
