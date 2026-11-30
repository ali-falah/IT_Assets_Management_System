import * as bcrypt from 'bcrypt';
import { UsersService } from './users.service';

describe('UsersService password changes', () => {
  it('returns 403 for an incorrect current password', async () => {
    const passwordHash = await bcrypt.hash('current-password', 4);
    const usersRepository = {
      findOne: jest.fn().mockResolvedValue({ id: 'user-1', name: 'User', passwordHash }),
      save: jest.fn(),
    };
    const service = new UsersService(
      usersRepository as any,
      {} as any,
      { log: jest.fn() } as any,
      { set: jest.fn() } as any,
    );

    await expect(service.changePassword('user-1', 'wrong-password', 'new-password')).rejects.toMatchObject({ status: 403 });
    expect(usersRepository.save).not.toHaveBeenCalled();
  });
});
