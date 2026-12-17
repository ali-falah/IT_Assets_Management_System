import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { DocumentsService } from './documents.service';
import { UpdateDocumentTemplateDto } from './dto/update-document-template.dto';
import { Request } from 'express';
import { JwtUser } from '../auth/strategies/jwt.strategy';

type AuthenticatedRequest = Request & { user: JwtUser };

@ApiTags('Document Templates')
@ApiBearerAuth()
@Controller('document-templates')
@Roles('admin')
export class DocumentTemplatesController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get(':type')
  @ApiOperation({ summary: 'Read a document template' })
  async get(@Param('type') type: string) {
    return this.documentsService.getTemplate(type);
  }

  @Put(':type')
  @ApiOperation({ summary: 'Update a document template' })
  async update(
    @Param('type') type: string,
    @Body() dto: UpdateDocumentTemplateDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.updateTemplate(type, dto, req.user.userId);
  }

  @Post(':type/logo')
  @ApiOperation({ summary: 'Upload the company logo for a document template' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    }),
  )
  uploadLogo(
    @Param('type') type: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.uploadLogo(type, file, req.user.userId);
  }

  @Post(':type/signature')
  @ApiOperation({
    summary: 'Upload the IT department representative signature',
  })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    }),
  )
  uploadSignature(
    @Param('type') type: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.uploadSignature(type, file, req.user.userId);
  }

  @Post(':type/preview')
  @ApiOperation({
    summary: 'Render a sample PDF from unsaved template content',
  })
  async preview(
    @Param('type') type: string,
    @Body() dto: UpdateDocumentTemplateDto,
  ) {
    const pdf = await this.documentsService.previewTemplate(type, dto.content);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: 'inline; filename="document-template-preview.pdf"',
    });
  }

  @Delete(':type/logo')
  @ApiOperation({ summary: 'Remove the company logo from a template' })
  removeLogo(@Param('type') type: string, @Req() req: AuthenticatedRequest) {
    return this.documentsService.removeLogo(type, req.user.userId);
  }

  @Delete(':type/signature')
  @ApiOperation({
    summary: 'Remove the IT department representative signature',
  })
  removeSignature(
    @Param('type') type: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.removeSignature(type, req.user.userId);
  }
}
