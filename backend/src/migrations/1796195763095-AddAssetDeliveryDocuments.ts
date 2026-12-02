import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAssetDeliveryDocuments1796195763095 implements MigrationInterface {
  name = 'AddAssetDeliveryDocuments1796195763095';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "employeeId" character varying');
    await queryRunner.query('ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "department" character varying');
    await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_users_employeeId" ON "users" ("employeeId") WHERE "employeeId" IS NOT NULL');

    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "manufacturer" character varying');
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "model" character varying');
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "deviceName" character varying');
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "chargerIncluded" boolean NOT NULL DEFAULT false');
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "accessories" text');

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "document_templates" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "type" character varying NOT NULL,
      "name" character varying NOT NULL,
      "content" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "logoObjectKey" character varying,
      "updatedById" uuid,
      "createdAt" timestamp with time zone NOT NULL DEFAULT now(),
      "updatedAt" timestamp with time zone NOT NULL DEFAULT now(),
      CONSTRAINT "PK_document_templates" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_document_templates_type" UNIQUE ("type")
    )`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "generated_documents" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "templateId" uuid,
      "documentType" character varying NOT NULL,
      "assetId" uuid,
      "employeeId" uuid,
      "status" character varying NOT NULL DEFAULT 'generated',
      "version" integer NOT NULL DEFAULT 1,
      "dataSnapshot" jsonb NOT NULL,
      "pdfObjectKey" character varying NOT NULL,
      "pdfFileName" character varying NOT NULL,
      "signedObjectKey" character varying,
      "signedMimeType" character varying,
      "signedFileName" character varying,
      "generatedById" uuid,
      "generatedAt" timestamp with time zone NOT NULL DEFAULT now(),
      "signedById" uuid,
      "signedAt" timestamp with time zone,
      "createdAt" timestamp with time zone NOT NULL DEFAULT now(),
      "updatedAt" timestamp with time zone NOT NULL DEFAULT now(),
      CONSTRAINT "PK_generated_documents" PRIMARY KEY ("id")
    )`);

    await queryRunner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'document_templates'::regclass AND conname = 'FK_document_templates_updated_by') THEN
        ALTER TABLE "document_templates" ADD CONSTRAINT "FK_document_templates_updated_by" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL;
      END IF;
    END $$;`);
    await queryRunner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'generated_documents'::regclass AND conname = 'FK_generated_documents_template') THEN
        ALTER TABLE "generated_documents" ADD CONSTRAINT "FK_generated_documents_template" FOREIGN KEY ("templateId") REFERENCES "document_templates"("id") ON DELETE SET NULL;
      END IF;
    END $$;`);
    await queryRunner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'generated_documents'::regclass AND conname = 'FK_generated_documents_asset') THEN
        ALTER TABLE "generated_documents" ADD CONSTRAINT "FK_generated_documents_asset" FOREIGN KEY ("assetId") REFERENCES "assets"("id") ON DELETE SET NULL;
      END IF;
    END $$;`);
    await queryRunner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'generated_documents'::regclass AND conname = 'FK_generated_documents_employee') THEN
        ALTER TABLE "generated_documents" ADD CONSTRAINT "FK_generated_documents_employee" FOREIGN KEY ("employeeId") REFERENCES "users"("id") ON DELETE SET NULL;
      END IF;
    END $$;`);
    await queryRunner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'generated_documents'::regclass AND conname = 'FK_generated_documents_generated_by') THEN
        ALTER TABLE "generated_documents" ADD CONSTRAINT "FK_generated_documents_generated_by" FOREIGN KEY ("generatedById") REFERENCES "users"("id") ON DELETE SET NULL;
      END IF;
    END $$;`);
    await queryRunner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'generated_documents'::regclass AND conname = 'FK_generated_documents_signed_by') THEN
        ALTER TABLE "generated_documents" ADD CONSTRAINT "FK_generated_documents_signed_by" FOREIGN KEY ("signedById") REFERENCES "users"("id") ON DELETE SET NULL;
      END IF;
    END $$;`);

    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_generated_documents_employee" ON "generated_documents" ("employeeId", "createdAt" DESC)');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_generated_documents_asset" ON "generated_documents" ("assetId", "createdAt" DESC)');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_generated_documents_status" ON "generated_documents" ("status")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "generated_documents"');
    await queryRunner.query('DROP TABLE IF EXISTS "document_templates"');
    await queryRunner.query('ALTER TABLE "assets" DROP COLUMN IF EXISTS "accessories"');
    await queryRunner.query('ALTER TABLE "assets" DROP COLUMN IF EXISTS "chargerIncluded"');
    await queryRunner.query('ALTER TABLE "assets" DROP COLUMN IF EXISTS "deviceName"');
    await queryRunner.query('ALTER TABLE "assets" DROP COLUMN IF EXISTS "model"');
    await queryRunner.query('ALTER TABLE "assets" DROP COLUMN IF EXISTS "manufacturer"');
    await queryRunner.query('DROP INDEX IF EXISTS "UQ_users_employeeId"');
    await queryRunner.query('ALTER TABLE "users" DROP COLUMN IF EXISTS "department"');
    await queryRunner.query('ALTER TABLE "users" DROP COLUMN IF EXISTS "employeeId"');
  }
}
