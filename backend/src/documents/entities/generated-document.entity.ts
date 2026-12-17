import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Asset } from '../../assets/entities/asset.entity';
import { User } from '../../users/entities/user.entity';
import { DocumentTemplate } from './document-template.entity';

@Entity('generated_documents')
export class GeneratedDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  templateId: string | null;

  @ManyToOne(() => DocumentTemplate, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'templateId' })
  template: DocumentTemplate | null;

  @Column()
  documentType: string;

  @Column({ type: 'uuid', nullable: true })
  assetId: string | null;

  @ManyToOne(() => Asset, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assetId' })
  asset: Asset | null;

  @Column({ type: 'uuid', nullable: true })
  employeeId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'employeeId' })
  employee: User | null;

  @Column({ default: 'generated' })
  status: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb' })
  dataSnapshot: Record<string, any>;

  @Column()
  pdfObjectKey: string;

  @Column()
  pdfFileName: string;

  @Column({ type: 'varchar', nullable: true })
  signedObjectKey: string | null;

  @Column({ type: 'varchar', nullable: true })
  signedMimeType: string | null;

  @Column({ type: 'varchar', nullable: true })
  signedFileName: string | null;

  @Column({ type: 'uuid', nullable: true })
  generatedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'generatedById' })
  generatedBy: User | null;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  generatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  signedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'signedById' })
  signedBy: User | null;

  @Column({ type: 'timestamptz', nullable: true })
  signedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
