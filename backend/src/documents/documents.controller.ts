import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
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
import { GenerateDocumentDto } from './dto/generate-document.dto';
import { DocumentsService } from './documents.service';
import { Request } from 'express';
import { JwtUser } from '../auth/strategies/jwt.strategy';

type AuthenticatedRequest = Request & { user: JwtUser };

@ApiTags('Documents')
@ApiBearerAuth()
@Controller('documents')
@Roles('admin', 'technician', 'viewer')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @ApiOperation({ summary: 'List generated delivery documents' })
  list(
    @Query('assetId') assetId?: string,
    @Query('employeeId') employeeId?: string,
  ) {
    return this.documentsService.list({ assetId, employeeId });
  }

  @Get('generate-defaults')
  @Roles('admin', 'technician')
  @ApiOperation({
    summary: 'Get default printed names for the generation form',
  })
  generateDefaults(
    @Query('assetId') assetId: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.getGenerateDefaults(assetId, req.user);
  }

  @Post('preview')
  @Roles('admin', 'technician')
  @ApiOperation({ summary: 'Preview a delivery PDF without saving it' })
  async preview(
    @Body() dto: GenerateDocumentDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const pdf = await this.documentsService.preview(dto, req.user.userId);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: 'inline; filename="delivery-document-preview.pdf"',
    });
  }

  @Post('generate')
  @Roles('admin', 'technician')
  @ApiOperation({ summary: 'Generate a PDF delivery document' })
  generate(@Body() dto: GenerateDocumentDto, @Req() req: AuthenticatedRequest) {
    return this.documentsService.generate(dto, req.user.userId);
  }

  @Post(':id/regenerate')
  @Roles('admin', 'technician')
  @ApiOperation({ summary: 'Generate a new version of an existing document' })
  regenerate(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.documentsService.regenerate(id, req.user.userId);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download the generated PDF or signed copy' })
  async download(@Param('id') id: string, @Query('kind') kind?: string) {
    const result = await this.documentsService.download(
      id,
      kind === 'signed' ? 'signed' : 'generated',
    );
    const safeName = result.fileName.replace(/["\r\n]/g, '');
    return new StreamableFile(result.stream, {
      type: result.mimeType,
      disposition: `attachment; filename="${safeName}"`,
    });
  }

  @Delete(':id/signed')
  @Roles('admin', 'technician')
  @ApiOperation({ summary: 'Delete the uploaded signed copy of a document' })
  deleteSigned(@Param('id') id: string) {
    return this.documentsService.deleteSigned(id);
  }

  @Delete(':id')
  @Roles('admin', 'technician')
  @ApiOperation({ summary: 'Delete a generated delivery document' })
  remove(@Param('id') id: string) {
    return this.documentsService.remove(id);
  }

  @Post(':id/signed')
  @Roles('admin', 'technician')
  @ApiOperation({ summary: 'Upload the signed copy of a generated document' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    }),
  )
  uploadSigned(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.uploadSigned(id, file, req.user.userId);
  }
}
