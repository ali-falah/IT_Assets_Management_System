import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { AssetAttachment } from '../../attachments/entities/asset-attachment.entity';
import { Assignment } from '../../assignments/entities/assignment.entity';
import { Category } from '../../categories/entities/category.entity';
import { Location } from '../../locations/entities/location.entity';
import { Status } from '../../statuses/entities/status.entity';
import { User } from '../../users/entities/user.entity';

@Entity('assets')
export class Asset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  serialNumber: string;

  @ManyToOne(() => Status, status => status.assets, { nullable: false })
  @JoinColumn({ name: 'statusId' })
  status: Status;

  @Column()
  statusId: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  lastTransactionDate: Date;

  @ManyToOne(() => Category, category => category.assets, { nullable: false })
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column()
  categoryId: string;

  @ManyToOne(() => Location, location => location.assets, { nullable: false })
  @JoinColumn({ name: 'locationId' })
  location: Location;

  @Column()
  locationId: string;

  @ManyToOne(() => User, user => user.assets, { nullable: true })
  @JoinColumn({ name: 'assignedUserId' })
  assignedUser: User;

  @Column({ nullable: true })
  assignedUserId: string | null;

  @Column({ nullable: true })
  imageUrl: string;

  @Column({ nullable: true })
  notes: string;

  @Column({ type: 'varchar', nullable: true })
  manufacturer?: string | null;

  @Column({ type: 'varchar', nullable: true })
  model?: string | null;

  @Column({ type: 'varchar', nullable: true })
  deviceName?: string | null;

  @Column({ type: 'boolean', default: false })
  chargerIncluded: boolean;

  @Column({ type: 'text', nullable: true })
  accessories?: string | null;

  @OneToMany(() => AssetAttachment, attachment => attachment.asset)
  attachments: AssetAttachment[];

  @OneToMany(() => Assignment, assignment => assignment.asset)
  assignments: Assignment[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
