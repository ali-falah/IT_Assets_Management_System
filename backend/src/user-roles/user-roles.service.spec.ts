import { UserRolesService } from './user-roles.service';

describe('UserRolesService', () => {
  it('prevents renaming canonical system roles', async () => {
    const repo = {
      findOne: jest.fn().mockResolvedValue({ id: 'admin-role', name: 'admin' }),
      update: jest.fn(),
    };
    const service = new UserRolesService(repo as any, {} as any);

    await expect(service.update('admin-role', { name: 'owner' })).rejects.toMatchObject({
      status: 400,
      message: 'System role "admin" cannot be renamed',
    });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('also rejects an empty-name rename attempt for a system role', async () => {
    const repo = {
      findOne: jest.fn().mockResolvedValue({ id: 'admin-role', name: 'admin' }),
      update: jest.fn(),
    };
    const service = new UserRolesService(repo as any, {} as any);

    await expect(service.update('admin-role', { name: '' })).rejects.toMatchObject({ status: 400 });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('prevents deleting canonical system roles', async () => {
    const repo = {
      findOne: jest.fn().mockResolvedValue({ id: 'admin-role', name: 'admin' }),
      delete: jest.fn(),
    };
    const usersRepository = { count: jest.fn() };
    const service = new UserRolesService(repo as any, usersRepository as any);

    await expect(service.remove('admin-role')).rejects.toMatchObject({
      status: 400,
      message: 'System role "admin" cannot be deleted',
    });
    expect(usersRepository.count).not.toHaveBeenCalled();
    expect(repo.delete).not.toHaveBeenCalled();
  });
});
