import * as bcrypt from 'bcrypt';
import dataSource from './data-source';
import { User } from './users/entities/user.entity';
import { UserRole } from './user-roles/entities/user-role.entity';

async function seedAdmin(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || 'Administrator';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('ADMIN_EMAIL must be a valid email address');
  }
  if (!password || password.length < 12) {
    throw new Error('ADMIN_PASSWORD must contain at least 12 characters');
  }

  await dataSource.initialize();
  try {
    const adminRole = await dataSource.getRepository(UserRole).findOne({ where: { name: 'admin' } });
    if (!adminRole) {
      throw new Error('Admin role not found; run the role/status seed migration first');
    }

    const users = dataSource.getRepository(User);
    let admin = await users.findOne({ where: { email } });
    const passwordHash = await bcrypt.hash(password, 12);
    if (admin) {
      admin.name = name;
      admin.passwordHash = passwordHash;
      admin.roleId = adminRole.id;
      admin.isActive = true;
      await users.save(admin);
    } else {
      admin = await users.save({
        name,
        email,
        passwordHash,
        roleId: adminRole.id,
        isActive: true,
      });
    }
    console.log('Admin seed completed.');
  } finally {
    await dataSource.destroy();
  }
}

seedAdmin().catch((error: Error) => {
  console.error(`Admin seed failed: ${error.message}`);
  process.exitCode = 1;
});
