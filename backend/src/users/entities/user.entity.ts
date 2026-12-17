import { Exclude } from 'class-transformer';
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Asset } from '../../assets/entities/asset.entity';
import { Assignment } from '../../assignments/entities/assignment.entity';
import { UserRole } from '../../user-roles/entities/user-role.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'varchar', unique: true, nullable: true })
  email?: string | null;




  @Column({ type: 'varchar', nullable: true, select: false })
  @Exclude()
  passwordHash?: string | null;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'varchar', nullable: true })
  employeeId?: string | null;

  @Column({ type: 'varchar', nullable: true })
  department?: string | null;

  @Column({ nullable: true })
  roleId: string;

  @ManyToOne(() => UserRole, { eager: true, nullable: true })
  @JoinColumn({ name: 'roleId' })
  role: UserRole;

  @OneToMany(() => Asset, asset => asset.assignedUser)
  assets: Asset[];

  @OneToMany(() => Assignment, assignment => assignment.user)
  assignments: Assignment[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
