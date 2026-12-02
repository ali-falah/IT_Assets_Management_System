import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityLogsModule } from '../activity-logs/activity-logs.module';
import { Asset } from '../assets/entities/asset.entity';
import { FilesModule } from '../files/files.module';
import { User } from '../users/entities/user.entity';
import { DocumentTemplatesController } from './document-templates.controller';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { DocumentTemplate } from './entities/document-template.entity';
import { GeneratedDocument } from './entities/generated-document.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DocumentTemplate,
      GeneratedDocument,
      Asset,
      User,
    ]),
    FilesModule,
    ActivityLogsModule,
  ],
  controllers: [DocumentsController, DocumentTemplatesController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
