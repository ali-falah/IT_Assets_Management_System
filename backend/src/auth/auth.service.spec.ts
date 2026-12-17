import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';

jest.mock('bcrypt', () => ({
  compare: jest.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  let users: { findByEmailWithPassword: jest.Mock; findByNameWithPassword: jest.Mock };
  let jwt: { sign: jest.Mock };
  let redis: { set: jest.Mock; del: jest.Mock };

  beforeEach(() => {
    users = {
      findByEmailWithPassword: jest.fn(),
      findByNameWithPassword: jest.fn(),
    };
    jwt = { sign: jest.fn().mockReturnValue('signed-token') };
    redis = { set: jest.fn().mockResolvedValue(undefined), del: jest.fn().mockResolvedValue(undefined) };
    service = new AuthService(users as any, jwt as any, redis as any);
    (bcrypt.compare as jest.Mock).mockReset();
  });

  it('rejects inactive users before checking the password', async () => {
    users.findByEmailWithPassword.mockResolvedValue({ id: 'u1', isActive: false, passwordHash: 'hash' });

    await expect(service.validateUser('user@example.com', 'password')).resolves.toBeNull();
    expect(bcrypt.compare).not.toHaveBeenCalled();
  });

  it('does not expose the password hash after validation', async () => {
    users.findByEmailWithPassword.mockResolvedValue({
      id: 'u1',
      name: 'Admin',
      email: 'admin@example.com',
      isActive: true,
      passwordHash: 'hash',
      role: { name: 'admin' },
    });
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);

    const user = await service.validateUser('admin@example.com', 'password');
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('blocks employee accounts from system login', async () => {
    users.findByEmailWithPassword.mockResolvedValue({
      id: 'u1',
      isActive: true,
      passwordHash: 'hash',
      role: { name: 'employee' },
    });
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);

    await expect(service.validateUser('employee@example.com', 'password')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('includes stable user identity and name in the JWT payload', async () => {
    const token = await service.login({
      id: 'u1',
      name: 'Admin',
      email: 'admin@example.com',
      role: { name: 'admin' },
    });

    expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({
      sub: 'u1',
      userId: 'u1',
      name: 'Admin',
      role: 'admin',
    }), {});
    expect(token.access_token).toBe('signed-token');
  });

  it('blacklists a logged-out token for the remaining token lifetime', async () => {
    const now = 1_000_000;
    jest.spyOn(Date, 'now').mockReturnValue(now * 1000);
    try {
      await service.logout('token', now + 120);
      expect(redis.set).toHaveBeenCalledWith('bl_token', 'true', 120);
    } finally {
      jest.restoreAllMocks();
    }
  });
});
