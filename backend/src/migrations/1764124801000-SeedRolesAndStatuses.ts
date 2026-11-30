import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeedRolesAndStatuses1764124801000 implements MigrationInterface {
  name = 'SeedRolesAndStatuses1764124801000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const roles = [
      ['admin', 'Full system administration'],
      ['technician', 'Asset management'],
      ['viewer', 'Read-only inventory access'],
      ['employee', 'Asset assignee without system access'],
    ] as const;
    for (const [name, description] of roles) {
      await queryRunner.query(
        'INSERT INTO "user_roles" ("name", "description") VALUES ($1, $2) ON CONFLICT ("name") DO NOTHING',
        [name, description],
      );
    }

    const statuses = [
      ['available', 'Stock', 'bg-emerald-100 text-emerald-700'],
      ['assigned', 'In-Use', 'bg-blue-100 text-blue-700'],
      ['removed', 'Removed', 'bg-slate-100 text-slate-700'],
      ['damaged', 'Damaged', 'bg-rose-100 text-rose-700'],
      ['on-hold', 'On-Hold', 'bg-purple-100 text-purple-700'],
    ] as const;
    for (const [slug, name, colorClass] of statuses) {
      await queryRunner.query(
        'INSERT INTO "statuses" ("name", "slug", "colorClass", "isSystem") VALUES ($1, $2, $3, true) ON CONFLICT ("slug") DO NOTHING',
        [name, slug, colorClass],
      );
      await queryRunner.query('UPDATE "statuses" SET "isSystem" = true WHERE "slug" = $1', [slug]);
    }
  }

  async down(): Promise<void> {
    throw new Error('The role/status seed migration cannot be reverted automatically because the records may be in use.');
  }
}
