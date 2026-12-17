import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveAssetProcurementFields1796021956836 implements MigrationInterface {
  name = 'RemoveAssetProcurementFields1796021956836';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "assets" DROP COLUMN IF EXISTS "purchaseDate"');
    await queryRunner.query('ALTER TABLE "assets" DROP COLUMN IF EXISTS "purchaseCost"');
    await queryRunner.query('ALTER TABLE "assets" DROP COLUMN IF EXISTS "vendor"');
    await queryRunner.query('ALTER TABLE "assets" DROP COLUMN IF EXISTS "model"');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "purchaseDate" date');
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "purchaseCost" numeric(12,2)');
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "vendor" character varying');
    await queryRunner.query('ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "model" character varying');
  }
}
