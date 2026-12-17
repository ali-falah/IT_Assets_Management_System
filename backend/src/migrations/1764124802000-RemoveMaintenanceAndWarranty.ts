import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveMaintenanceAndWarranty1764124802000 implements MigrationInterface {
  name = 'RemoveMaintenanceAndWarranty1764124802000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS "maintenance"');
    await queryRunner.query('ALTER TABLE "assets" DROP COLUMN IF EXISTS "warrantyExpiry"');
  }

  async down(): Promise<void> {
    throw new Error('Maintenance and warranty tracking were intentionally removed and cannot be restored by this migration.');
  }
}
