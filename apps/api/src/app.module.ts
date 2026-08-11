import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { ServeStaticModule } from '@nestjs/serve-static'
import { ScheduleModule } from '@nestjs/schedule'
import { join } from 'path'
import { AppController } from './app.controller'
import { PrismaModule } from './prisma/prisma.module'
import { SecurityModule } from './security/security.module'
import { FilesModule } from './modules/files/files.module'
import { ContentStrategiesModule } from './modules/content-strategies/content-strategies.module'
import { StylesModule } from './modules/styles/styles.module'
import { SourcesModule } from './modules/sources/sources.module'
import { ModelsModule } from './modules/models/models.module'
import { MaterialsModule } from './modules/materials/materials.module'
import { ArticlesModule } from './modules/articles/articles.module'
import { WorkbenchModule } from './modules/workbench/workbench.module'
import { HotspotsModule } from './modules/hotspots/hotspots.module'
import { DashboardModule } from './modules/dashboard/dashboard.module'
import { AIModule } from './modules/ai/ai.module'
import { ScheduledTasksModule } from './modules/scheduled-tasks/scheduled-tasks.module'
import { OperationLogsModule } from './modules/operation-logs/operation-logs.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ServeStaticModule.forRoot({
      rootPath: join(
        process.cwd(),
        process.env.STORAGE_DIR ?? '../../storage/uploads',
      ),
      serveRoot: process.env.UPLOADS_BASE_URL ?? '/uploads',
    }),
    PrismaModule,
    SecurityModule,
    FilesModule,
    ContentStrategiesModule,
    StylesModule,
    SourcesModule,
    ModelsModule,
    MaterialsModule,
    ArticlesModule,
    WorkbenchModule,
    HotspotsModule,
    DashboardModule,
    AIModule,
    ScheduledTasksModule,
    OperationLogsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
