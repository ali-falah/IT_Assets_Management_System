import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1764124800000 implements MigrationInterface {
  name = 'InitialSchema1764124800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "user_roles" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "name" character varying NOT NULL,
      "description" character varying,
      "colorClass" character varying,
      "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
      "updatedAt" timestamp without time zone NOT NULL DEFAULT now(),
      CONSTRAINT "PK_user_roles" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_user_roles_name" UNIQUE ("name")
    )`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "statuses" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "name" character varying NOT NULL,
      "colorClass" character varying,
      "isSystem" boolean NOT NULL DEFAULT false,
      "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
      "updatedAt" timestamp without time zone NOT NULL DEFAULT now(),
      "slug" character varying NOT NULL,
      CONSTRAINT "PK_2fd3770acdb67736f1a3e3d5399" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_037e43ea842b18ce4e5f4dcfd06" UNIQUE ("name"),
      CONSTRAINT "UQ_statuses_slug" UNIQUE ("slug")
    )`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "categories" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "name" character varying NOT NULL,
      "description" character varying,
      "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
      "updatedAt" timestamp without time zone NOT NULL DEFAULT now(),
      "icon" character varying NOT NULL DEFAULT 'package',
      "color" character varying NOT NULL DEFAULT 'slate',
      CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_8b0be371d28245da6e4f4b61878" UNIQUE ("name")
    )`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "locations" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "name" character varying NOT NULL,
      "address" character varying,
      "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
      "updatedAt" timestamp without time zone NOT NULL DEFAULT now(),
      CONSTRAINT "PK_7cc1c9e3853b94816c094825e74" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_227023051ab1fedef7a3b6c7e2a" UNIQUE ("name")
    )`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "users" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "name" character varying NOT NULL,
      "email" character varying,
      "passwordHash" character varying,
      "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
      "updatedAt" timestamp without time zone NOT NULL DEFAULT now(),
      "roleId" uuid,
      "isActive" boolean NOT NULL DEFAULT true,
      CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email")
    )`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "assets" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "name" character varying NOT NULL,
      "serialNumber" character varying NOT NULL,
      "categoryId" uuid NOT NULL,
      "locationId" uuid NOT NULL,
      "assignedUserId" uuid,
      "imageUrl" character varying,
      "notes" text,
      "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
      "updatedAt" timestamp without time zone NOT NULL DEFAULT now(),
      "statusId" uuid NOT NULL,
      "lastTransactionDate" timestamp without time zone NOT NULL DEFAULT now(),
      "purchaseDate" date,
      "purchaseCost" numeric(12,2),
      "vendor" character varying,
      "model" character varying,
      CONSTRAINT "PK_da96729a8b113377cfb6a62439c" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_6d1ff17a763abe352afe92921d6" UNIQUE ("serialNumber")
    )`);
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "purchaseDate" date');
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "purchaseCost" numeric(12,2)');
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "vendor" character varying');
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "model" character varying');
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "assignments" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "assetId" uuid NOT NULL,
      "userId" uuid NOT NULL,
      "assignedAt" timestamp without time zone NOT NULL,
      "returnedAt" timestamp without time zone,
      "notes" text,
      "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
      "updatedAt" timestamp without time zone NOT NULL DEFAULT now(),
      CONSTRAINT "PK_c54ca359535e0012b04dcbd80ee" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "activity_logs" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "action" character varying NOT NULL,
      "message" character varying NOT NULL,
      "entityId" character varying,
      "entityName" character varying,
      "secondaryId" character varying,
      "secondaryName" character varying,
      "actorId" character varying,
      "actorName" character varying,
      "meta" jsonb,
      "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
      CONSTRAINT "PK_f25287b6140c5ba18d38776a796" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "asset_attachments" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "assetId" uuid NOT NULL,
      "fileName" character varying NOT NULL,
      "mimeType" character varying NOT NULL,
      "size" integer NOT NULL,
      "objectKey" character varying NOT NULL,
      "uploadedById" uuid,
      "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
      CONSTRAINT "PK_asset_attachments" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "notifications" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "userId" uuid NOT NULL,
      "type" character varying NOT NULL,
      "title" character varying NOT NULL,
      "message" text NOT NULL,
      "entityType" character varying,
      "entityId" character varying,
      "isRead" boolean NOT NULL DEFAULT false,
      "readAt" timestamp without time zone,
      "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
      CONSTRAINT "PK_notifications" PRIMARY KEY ("id")
    )`);

    await this.addConstraint(queryRunner, 'users', 'FK_368e146b785b574f42ae9e53d5e', 'FOREIGN KEY ("roleId") REFERENCES "user_roles"("id")');
    await this.addConstraint(queryRunner, 'assets', 'FK_eac224433eb66ded5ab3222718c', 'FOREIGN KEY ("statusId") REFERENCES "statuses"("id")');
    await this.addConstraint(queryRunner, 'assets', 'FK_2e847f9d0120b4ca0d7269dda0e', 'FOREIGN KEY ("categoryId") REFERENCES "categories"("id")');
    await this.addConstraint(queryRunner, 'assets', 'FK_b594ab59868668b4a1fdbcd97f6', 'FOREIGN KEY ("locationId") REFERENCES "locations"("id")');
    await this.addConstraint(queryRunner, 'assets', 'FK_b9879eb8360ce4bdea3aed0f00a', 'FOREIGN KEY ("assignedUserId") REFERENCES "users"("id")');
    await this.addConstraint(queryRunner, 'assignments', 'FK_4b8be0008f0435cc90587a16638', 'FOREIGN KEY ("assetId") REFERENCES "assets"("id")');
    await this.addConstraint(queryRunner, 'assignments', 'FK_a6f942932652357658b130088ad', 'FOREIGN KEY ("userId") REFERENCES "users"("id")');
    await this.addConstraint(queryRunner, 'asset_attachments', 'FK_asset_attachments_asset', 'FOREIGN KEY ("assetId") REFERENCES "assets"("id") ON DELETE CASCADE');
    await this.addConstraint(queryRunner, 'asset_attachments', 'FK_asset_attachments_uploaded_by', 'FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL');
    await this.addConstraint(queryRunner, 'notifications', 'FK_notifications_user', 'FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE');

    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_assets_status" ON "assets" ("statusId")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_assets_category" ON "assets" ("categoryId")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_assets_location" ON "assets" ("locationId")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_assets_assigned_user" ON "assets" ("assignedUserId")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_assets_created" ON "assets" ("createdAt" DESC)');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_assignments_asset_active" ON "assignments" ("assetId", "returnedAt")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_assignments_user" ON "assignments" ("userId")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_activity_created" ON "activity_logs" ("createdAt" DESC)');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_activity_actor" ON "activity_logs" ("actorId")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_users_role_active" ON "users" ("roleId", "isActive")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_asset_attachments_asset" ON "asset_attachments" ("assetId", "createdAt")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_notifications_user_created" ON "notifications" ("userId", "createdAt")');
    await queryRunner.query('CREATE INDEX IF NOT EXISTS "IDX_notifications_user_unread" ON "notifications" ("userId", "isRead")');
  }

  async down(): Promise<void> {
    throw new Error('The initial schema migration cannot be reverted automatically; restore a backup instead.');
  }

  private async addConstraint(queryRunner: QueryRunner, table: string, name: string, definition: string): Promise<void> {
    await queryRunner.query(`DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = '${table}'::regclass AND conname = '${name}'
      ) THEN
        ALTER TABLE "${table}" ADD CONSTRAINT "${name}" ${definition};
      END IF;
    END $$;`);
  }
}
