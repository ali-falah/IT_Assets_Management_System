import { UsersController } from './users.controller';

describe('UsersController identity', () => {
  it('passes the JWT userId to self-deletion protection', () => {
    const service = { remove: jest.fn().mockResolvedValue(undefined) };
    const controller = new UsersController(service as any);

    controller.remove('u1', { user: { userId: 'u1' } }, '');

    expect(service.remove).toHaveBeenCalledWith('u1', 'u1', false);
  });
});
