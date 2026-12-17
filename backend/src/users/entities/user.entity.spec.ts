import { instanceToPlain } from 'class-transformer';
import { User } from './user.entity';

describe('User serialization', () => {
  it('never serializes passwordHash', () => {
    const user = Object.assign(new User(), {
      id: 'u1',
      name: 'Admin',
      email: 'admin@example.com',
      passwordHash: '$2b$10$secret',
      isActive: true,
    });

    const plain = instanceToPlain(user);
    expect(plain).not.toHaveProperty('passwordHash');
    expect(plain).toMatchObject({ id: 'u1', name: 'Admin', email: 'admin@example.com' });
  });
});
