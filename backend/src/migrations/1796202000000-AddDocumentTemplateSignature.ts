import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDocumentTemplateSignature1796202000000 implements MigrationInterface {
  name = 'AddDocumentTemplateSignature1796202000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "document_templates" ADD COLUMN IF NOT EXISTS "signatureObjectKey" character varying');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "document_templates" DROP COLUMN IF EXISTS "signatureObjectKey"');
  }
}
