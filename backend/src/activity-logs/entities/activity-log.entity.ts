import {
  Column,
  CreateDateColumn,
  Entity, PrimaryGeneratedColumn
} from 'typeorm';

export type ActivityAction =
  | 'asset_created'
  | 'asset_updated'
  | 'asset_deleted'
  | 'asset_assigned'
  | 'asset_returned'
  | 'asset_bulk_updated'
  | 'asset_imported'
  | 'asset_attachment_added'
  | 'asset_attachment_deleted'
  | 'user_created'
  | 'user_updated'
  | 'user_imported'
  | 'user_deleted'
  | 'document_generated'
  | 'document_regenerated'
  | 'document_signed_uploaded'
  | 'document_signed_deleted'
  | 'document_deleted'
  | 'document_template_updated';

@Entity('activity_logs')
export class ActivityLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  action: ActivityAction;

  /** Human-readable description */
  @Column()
  message: string;

  /** ID of the entity affected (asset id, user id, …) */
  @Column({ nullable: true })
  entityId: string;

  /** Name snapshot at the time of the event */
  @Column({ nullable: true })
  entityName: string;

  /** Secondary entity (e.g., the user an asset was assigned to) */
  @Column({ nullable: true })
  secondaryId: string;

  @Column({ nullable: true })
  secondaryName: string;

  /** Who performed the action (optional – from JWT context) */
  @Column({ nullable: true })
  actorId: string;

  @Column({ nullable: true })
  actorName: string;

  /** Extra metadata (old→new category, location change, etc.) */
  @Column({ type: 'jsonb', nullable: true })
  meta: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}
