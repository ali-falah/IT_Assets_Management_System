import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { FindOptionsWhere, Repository } from 'typeorm';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { Asset } from '../assets/entities/asset.entity';
import { FilesService } from '../files/files.service';
import { User } from '../users/entities/user.entity';
import { GenerateDocumentDto } from './dto/generate-document.dto';
import { UpdateDocumentTemplateDto } from './dto/update-document-template.dto';
import {
  DEFAULT_DELIVERY_TEMPLATE,
  DOCUMENT_TYPES,
} from './document-template.defaults';
import { DocumentSnapshot, renderDeliveryPdf } from './document-pdf.service';
import { DocumentTemplate } from './entities/document-template.entity';
import { GeneratedDocument } from './entities/generated-document.entity';

const TEMPLATE_TYPE = DOCUMENT_TYPES.assetDelivery;
const SIGNED_MIME_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];

@Injectable()
export class DocumentsService {
  constructor(
    @InjectRepository(DocumentTemplate)
    private readonly templatesRepository: Repository<DocumentTemplate>,
    @InjectRepository(GeneratedDocument)
    private readonly documentsRepository: Repository<GeneratedDocument>,
    @InjectRepository(Asset)
    private readonly assetsRepository: Repository<Asset>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly filesService: FilesService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  async getTemplate(type: string = TEMPLATE_TYPE) {
    this.assertType(type);
    const template = await this.getTemplateEntity(type);
    return this.withAssetUrls(template);
  }

  async updateTemplate(
    type: string,
    dto: UpdateDocumentTemplateDto,
    userId: string,
  ) {
    this.assertType(type);
    const template = await this.getTemplateEntity(type);
    template.content = this.normalizeContent(dto.content);
    if (dto.name?.trim()) template.name = dto.name.trim();
    template.updatedById = userId;
    const saved = await this.templatesRepository.save(template);
    await this.activityLogs.log({
      action: 'document_template_updated',
      message: `Document template "${saved.name}" was updated`,
      entityId: saved.id,
      entityName: saved.name,
      meta: { type },
    });
    return this.withAssetUrls(saved);
  }

  async uploadLogo(type: string, file: Express.Multer.File, userId: string) {
    this.assertType(type);
    const template = await this.getTemplateEntity(type);
    const oldKey = template.logoObjectKey;
    const objectKey = await this.filesService.uploadObject(
      file,
      `document-templates/${type}`,
      {
        maxSize: 2 * 1024 * 1024,
        allowedMimeTypes: ['image/png', 'image/jpeg'],
      },
    );
    template.logoObjectKey = objectKey;
    template.updatedById = userId;
    const saved = await this.templatesRepository.save(template);
    if (oldKey)
      await this.filesService.removeObject(oldKey).catch(() => undefined);
    return this.withAssetUrls(saved);
  }

  async removeLogo(type: string, userId: string) {
    this.assertType(type);
    const template = await this.getTemplateEntity(type);
    const oldKey = template.logoObjectKey;
    template.logoObjectKey = null;
    template.updatedById = userId;
    const saved = await this.templatesRepository.save(template);
    if (oldKey)
      await this.filesService.removeObject(oldKey).catch(() => undefined);
    return this.withAssetUrls(saved);
  }

  async uploadSignature(
    type: string,
    file: Express.Multer.File,
    userId: string,
  ) {
    this.assertType(type);
    const template = await this.getTemplateEntity(type);
    const oldKey = template.signatureObjectKey;
    const objectKey = await this.filesService.uploadObject(
      file,
      `document-templates/${type}`,
      {
        maxSize: 2 * 1024 * 1024,
        allowedMimeTypes: ['image/png', 'image/jpeg'],
      },
    );
    template.signatureObjectKey = objectKey;
    template.updatedById = userId;
    const saved = await this.templatesRepository.save(template);
    if (oldKey)
      await this.filesService.removeObject(oldKey).catch(() => undefined);
    return this.withAssetUrls(saved);
  }

  async removeSignature(type: string, userId: string) {
    this.assertType(type);
    const template = await this.getTemplateEntity(type);
    const oldKey = template.signatureObjectKey;
    template.signatureObjectKey = null;
    template.updatedById = userId;
    const saved = await this.templatesRepository.save(template);
    if (oldKey)
      await this.filesService.removeObject(oldKey).catch(() => undefined);
    return this.withAssetUrls(saved);
  }

  async previewTemplate(
    type: string,
    content: Record<string, any>,
  ): Promise<Buffer> {
    this.assertType(type);
    const template = await this.getTemplateEntity(type);
    const normalized = this.normalizeContent(content);
    const [logo, signature] = await Promise.all([
      template.logoObjectKey
        ? this.filesService
            .getObjectBuffer(template.logoObjectKey)
            .catch(() => null)
        : null,
      template.signatureObjectKey
        ? this.filesService
            .getObjectBuffer(template.signatureObjectKey)
            .catch(() => null)
        : null,
    ]);
    const sampleEmployeeName =
      (normalized.previewEmployeeName || '').trim() || 'Sample Employee';
    const representativeName =
      (normalized.itRepresentativeName || '').trim() || 'IT Department';
    const snapshot: DocumentSnapshot = {
      deliveryDate: new Date().toISOString().slice(0, 10),
      deliveryDateText: new Date().toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      employeeName: sampleEmployeeName,
      employeeId: 'EMP-0001',
      department: 'IT',
      serialNumber: 'SAMPLE-0001',
      assetName: 'Dell Latitude 7480',
      manufacturer: 'Dell',
      hardwareType: 'Laptops',
      model: 'Latitude 7480',
      deviceName: 'ICCE-L-SAMPLE-0001',
      chargerIncluded: 'Yes',
      assignedTo: sampleEmployeeName,
      accessories: 'Mouse, keyboard, 2 monitors, dock',
      itRepresentative: representativeName,
      companyName: 'ICCEnergy',
    };
    return renderDeliveryPdf(normalized, snapshot, logo, signature);
  }

  async generate(dto: GenerateDocumentDto, userId: string) {
    const { asset, employee } = await this.resolveAssetAndEmployee(dto);
    const template = await this.getTemplateEntity(TEMPLATE_TYPE);
    return this.createDocument(asset, employee, template, dto, userId);
  }

  async preview(dto: GenerateDocumentDto, userId: string): Promise<Buffer> {
    const { asset, employee } = await this.resolveAssetAndEmployee(dto);
    const template = await this.getTemplateEntity(TEMPLATE_TYPE);
    const generatedBy = await this.findUserSummary(userId);
    const representativeName = this.resolveRepresentativeName(
      template,
      dto.itRepresentativeName,
      generatedBy?.name,
    );
    const snapshot = this.buildSnapshot(
      asset,
      employee,
      representativeName,
      dto,
    );
    const [logo, signature] = await this.loadTemplateAssets(template);
    const content = this.normalizeContent(template.content);
    return renderDeliveryPdf(content, snapshot, logo, signature);
  }

  async getGenerateDefaults(
    assetId: string | undefined,
    user: { name?: string },
  ) {
    const template = await this.getTemplateEntity(TEMPLATE_TYPE);
    let employeeName = '';
    if (assetId) {
      const asset = await this.assetsRepository.findOne({
        where: { id: assetId },
        relations: ['assignedUser'],
      });
      employeeName = asset?.assignedUser?.name || '';
    }
    return {
      employeeName,
      itRepresentativeName: this.resolveRepresentativeName(
        template,
        undefined,
        user?.name,
      ),
    };
  }

  private async resolveAssetAndEmployee(dto: GenerateDocumentDto) {
    const asset = await this.assetsRepository.findOne({
      where: { id: dto.assetId },
      relations: ['category', 'assignedUser'],
    });
    if (!asset)
      throw new NotFoundException(`Asset with ID ${dto.assetId} not found`);

    const employeeId = dto.employeeId || asset.assignedUserId;
    if (!employeeId) {
      throw new BadRequestException(
        'Assign this asset to an employee before generating a delivery document',
      );
    }
    if (asset.assignedUserId !== employeeId) {
      throw new BadRequestException(
        'The asset is not assigned to this employee',
      );
    }

    const employee = await this.usersRepository.findOne({
      where: { id: employeeId },
      relations: ['role'],
    });
    if (!employee)
      throw new NotFoundException(`Employee with ID ${employeeId} not found`);
    return { asset, employee };
  }

  private findUserSummary(userId: string) {
    return this.usersRepository.findOne({
      where: { id: userId },
      select: { id: true, name: true },
    });
  }

  private resolveRepresentativeName(
    template: DocumentTemplate,
    override?: string,
    generatedByName?: string,
  ): string {
    return (
      (override || '').trim() ||
      (template.content?.itRepresentativeName || '').trim() ||
      (generatedByName || '').trim() ||
      'IT Department'
    );
  }

  private loadTemplateAssets(
    template: DocumentTemplate,
  ): Promise<[Buffer | null, Buffer | null]> {
    return Promise.all([
      template.logoObjectKey
        ? this.filesService
            .getObjectBuffer(template.logoObjectKey)
            .catch(() => null)
        : null,
      template.signatureObjectKey
        ? this.filesService
            .getObjectBuffer(template.signatureObjectKey)
            .catch(() => null)
        : null,
    ]);
  }

  async regenerate(id: string, userId: string) {
    const original = await this.getDocument(id);
    if (!original.assetId || !original.employeeId) {
      throw new BadRequestException(
        'The original document is no longer linked to an asset and employee',
      );
    }

    const [asset, employee, template] = await Promise.all([
      this.assetsRepository.findOne({
        where: { id: original.assetId },
        relations: ['category', 'assignedUser'],
      }),
      this.usersRepository.findOne({
        where: { id: original.employeeId },
        relations: ['role'],
      }),
      this.getTemplateEntity(TEMPLATE_TYPE),
    ]);
    if (!asset || !employee)
      throw new NotFoundException(
        'The original asset or employee no longer exists',
      );

    const snapshot = original.dataSnapshot as DocumentSnapshot;
    return this.createDocument(
      asset,
      employee,
      template,
      {
        assetId: asset.id,
        manufacturer: snapshot.manufacturer,
        model: snapshot.model,
        deviceName: snapshot.deviceName,
        chargerIncluded: snapshot.chargerIncluded === 'Yes',
        accessories: snapshot.accessories,
      },
      userId,
    );
  }

  async list(query: { assetId?: string; employeeId?: string }) {
    const where: FindOptionsWhere<GeneratedDocument> = {};
    if (query.assetId) where.assetId = query.assetId;
    if (query.employeeId) where.employeeId = query.employeeId;
    return this.documentsRepository.find({
      where,
      relations: ['asset', 'employee', 'generatedBy', 'signedBy'],
      order: { generatedAt: 'DESC' },
    });
  }

  async download(id: string, kind: 'generated' | 'signed' = 'generated') {
    const document = await this.getDocument(id);
    const objectKey =
      kind === 'signed' ? document.signedObjectKey : document.pdfObjectKey;
    if (!objectKey)
      throw new NotFoundException('Signed document has not been uploaded yet');
    const { stream } = await this.filesService.getObject(objectKey);
    return {
      document,
      stream,
      fileName:
        kind === 'signed'
          ? document.signedFileName || document.pdfFileName
          : document.pdfFileName,
      mimeType:
        kind === 'signed'
          ? document.signedMimeType || 'application/octet-stream'
          : 'application/pdf',
    };
  }

  async uploadSigned(id: string, file: Express.Multer.File, userId: string) {
    const document = await this.getDocument(id);
    if (document.status === 'signed' && document.signedObjectKey) {
      throw new ConflictException('This document already has a signed copy');
    }
    if (!file) throw new BadRequestException('A signed file is required');
    if (!SIGNED_MIME_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(
        'Upload the signed document as PDF, PNG, or JPEG',
      );
    }

    const objectKey = await this.filesService.uploadObject(
      file,
      `documents/${document.employeeId || 'unknown'}`,
      {
        maxSize: 10 * 1024 * 1024,
        allowedMimeTypes: SIGNED_MIME_TYPES,
      },
    );
    document.signedObjectKey = objectKey;
    document.signedMimeType = file.mimetype;
    document.signedFileName = file.originalname;
    document.signedById = userId;
    document.signedAt = new Date();
    document.status = 'signed';
    const saved = await this.documentsRepository.save(document);

    await this.activityLogs.log({
      action: 'document_signed_uploaded',
      message: `Signed copy uploaded for ${document.pdfFileName}`,
      entityId: document.assetId || document.id,
      entityName: document.asset?.name || document.pdfFileName,
      secondaryId: document.employeeId || undefined,
      secondaryName: document.employee?.name || undefined,
      meta: {
        documentId: document.id,
        version: document.version,
        signedFileName: file.originalname,
        serialNumber: document.asset?.serialNumber,
        assignedUser: document.asset?.assignedUser?.name || 'Stock',
      },
    });
    return saved;
  }

  async deleteSigned(id: string) {
    const document = await this.getDocument(id);
    if (!document.signedObjectKey) {
      throw new NotFoundException('This document has no signed copy to delete');
    }
    const signedFileName = document.signedFileName;
    await this.filesService
      .removeObject(document.signedObjectKey)
      .catch(() => undefined);
    document.signedObjectKey = null;
    document.signedMimeType = null;
    document.signedFileName = null;
    document.signedById = null;
    document.signedAt = null;
    document.status = 'generated';
    await this.documentsRepository.save(document);
    await this.activityLogs.log({
      action: 'document_signed_deleted',
      message: `Signed copy${signedFileName ? ` "${signedFileName}"` : ''} deleted for ${document.pdfFileName}`,
      entityId: document.assetId || document.id,
      entityName: document.asset?.name || document.pdfFileName,
      secondaryId: document.employeeId || undefined,
      secondaryName: document.employee?.name || undefined,
      meta: {
        documentId: document.id,
        version: document.version,
        signedFileName,
        serialNumber: document.asset?.serialNumber,
        assignedUser: document.asset?.assignedUser?.name || 'Stock',
      },
    });
    return this.getDocument(document.id);
  }

  async remove(id: string) {
    const document = await this.getDocument(id);
    const objectKeys = [document.pdfObjectKey, document.signedObjectKey].filter(
      (key): key is string => !!key,
    );
    await Promise.all(
      objectKeys.map(key =>
        this.filesService.removeObject(key).catch(() => undefined),
      ),
    );
    await this.documentsRepository.delete(document.id);
    await this.activityLogs.log({
      action: 'document_deleted',
      message: `Delivery document ${document.pdfFileName} (v${document.version}) was deleted`,
      entityId: document.assetId || document.id,
      entityName: document.asset?.name || document.pdfFileName,
      secondaryId: document.employeeId || undefined,
      secondaryName: document.employee?.name || undefined,
      meta: {
        documentId: document.id,
        version: document.version,
        pdfFileName: document.pdfFileName,
        signedFileName: document.signedFileName,
        serialNumber: document.asset?.serialNumber,
        assignedUser: document.asset?.assignedUser?.name || 'Stock',
      },
    });
    return { success: true };
  }

  private async createDocument(
    asset: Asset,
    employee: User,
    template: DocumentTemplate,
    overrides: Partial<GenerateDocumentDto>,
    userId: string,
  ): Promise<GeneratedDocument> {
    const generatedBy = await this.findUserSummary(userId);
    const representativeName = this.resolveRepresentativeName(
      template,
      overrides.itRepresentativeName,
      generatedBy?.name,
    );
    const snapshot = this.buildSnapshot(
      asset,
      employee,
      representativeName,
      overrides,
    );
    const version = await this.nextVersion(asset.id, employee.id);
    const id = randomUUID();
    const fileName = this.fileName(snapshot);
    const [logo, signature] = await this.loadTemplateAssets(template);
    const content = this.normalizeContent(template.content);
    const pdf = await renderDeliveryPdf(content, snapshot, logo, signature);
    const objectKey = await this.filesService.putBuffer(
      pdf,
      `documents/${employee.id}/${id}`,
      fileName,
      'application/pdf',
    );

    try {
      const document = await this.documentsRepository.save(
        this.documentsRepository.create({
          id,
          templateId: template.id,
          documentType: TEMPLATE_TYPE,
          assetId: asset.id,
          employeeId: employee.id,
          status: 'generated',
          version,
          dataSnapshot: snapshot,
          pdfObjectKey: objectKey,
          pdfFileName: fileName,
          generatedById: userId,
          generatedAt: new Date(),
        }),
      );

      await this.activityLogs.log({
        action: 'document_generated',
        message: `Delivery document generated for ${employee.name} (${asset.serialNumber})`,
        entityId: asset.id,
        entityName: asset.name,
        secondaryId: employee.id,
        secondaryName: employee.name,
        meta: {
          documentId: document.id,
          version,
          serialNumber: asset.serialNumber,
          assignedUser: asset.assignedUser?.name || employee.name || 'Stock',
        },
      });
      return this.getDocument(document.id);
    } catch (error) {
      await this.filesService.removeObject(objectKey).catch(() => undefined);
      throw error;
    }
  }

  private buildSnapshot(
    asset: Asset,
    employee: User,
    itRepresentative: string,
    overrides: Partial<GenerateDocumentDto>,
  ): DocumentSnapshot {
    const deliveryDate = overrides.deliveryDate
      ? new Date(overrides.deliveryDate)
      : new Date();
    if (Number.isNaN(deliveryDate.getTime())) {
      throw new BadRequestException('Invalid delivery date');
    }
    const name = (asset.name || '').trim();
    const manufacturer = (
      overrides.manufacturer ||
      asset.manufacturer ||
      name.split(/\s+/)[0] ||
      ''
    ).trim();
    const model = (overrides.model || asset.model || name || '').trim();
    const deviceName = (
      overrides.deviceName ||
      asset.deviceName ||
      this.defaultDeviceName(asset)
    ).trim();
    const chargerIncluded =
      overrides.chargerIncluded ?? asset.chargerIncluded ?? false;
    const printedEmployeeName =
      (overrides.employeeName || '').trim() || employee.name || '';

    return {
      deliveryDate: deliveryDate.toISOString().slice(0, 10),
      deliveryDateText: deliveryDate.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      employeeName: printedEmployeeName,
      employeeId: employee.employeeId || '',
      department: employee.department || '',
      serialNumber: asset.serialNumber || '',
      assetName: asset.name || '',
      manufacturer,
      hardwareType: asset.category?.name || '',
      model,
      deviceName,
      chargerIncluded: chargerIncluded ? 'Yes' : 'No',
      assignedTo: printedEmployeeName,
      accessories: (overrides.accessories ?? asset.accessories ?? '').trim(),
      itRepresentative,
      companyName: 'ICCEnergy',
    };
  }

  private defaultDeviceName(asset: Asset): string {
    const category = (asset.category?.name || '').toLowerCase();
    const prefix = category.includes('laptop')
      ? 'L'
      : category.includes('desktop')
        ? 'D'
        : category.includes('monitor')
          ? 'M'
          : 'A';
    return `ICCE-${prefix}-${asset.serialNumber || ''}`;
  }

  private fileName(snapshot: DocumentSnapshot): string {
    return `ICCEnergy_IT_Asset_Delivery_${snapshot.serialNumber}_${snapshot.deliveryDate}.pdf`
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-');
  }

  private async nextVersion(
    assetId: string,
    employeeId: string,
  ): Promise<number> {
    const result = await this.documentsRepository
      .createQueryBuilder('document')
      .select('COALESCE(MAX(document.version), 0)', 'max')
      .where('document.assetId = :assetId', { assetId })
      .andWhere('document.employeeId = :employeeId', { employeeId })
      .getRawOne<{ max: string }>();
    return Number(result?.max || 0) + 1;
  }

  private async getTemplateEntity(type: string): Promise<DocumentTemplate> {
    const existing = await this.templatesRepository.findOne({
      where: { type },
      relations: ['updatedBy'],
    });
    if (existing) {
      existing.content = this.normalizeContent(existing.content);
      return existing;
    }
    const template = this.templatesRepository.create({
      type,
      name: 'ICCEnergy IT Asset Delivery Confirmation',
      content: { ...DEFAULT_DELIVERY_TEMPLATE },
    });
    return this.templatesRepository.save(template);
  }

  private normalizeContent(
    content: Record<string, unknown> | null | undefined,
  ): Record<string, string> {
    const defaults: Record<string, string> = DEFAULT_DELIVERY_TEMPLATE;
    const normalized: Record<string, string> = {};
    for (const key of Object.keys(defaults)) {
      const value = content?.[key];
      normalized[key] =
        typeof value === 'string' ? value : (defaults[key] ?? '');
    }
    return normalized;
  }

  private withAssetUrls(template: DocumentTemplate) {
    return {
      ...template,
      logoUrl: template.logoObjectKey
        ? `/files/content/${template.logoObjectKey}`
        : null,
      signatureUrl: template.signatureObjectKey
        ? `/files/content/${template.signatureObjectKey}`
        : null,
    };
  }

  private assertType(type: string): void {
    if (type !== TEMPLATE_TYPE)
      throw new NotFoundException(`Document template "${type}" not found`);
  }

  private async getDocument(id: string): Promise<GeneratedDocument> {
    const document = await this.documentsRepository.findOne({
      where: { id },
      relations: ['asset', 'asset.assignedUser', 'employee', 'generatedBy', 'signedBy', 'template'],
    });
    if (!document)
      throw new NotFoundException(`Document with ID ${id} not found`);
    return document;
  }
}
