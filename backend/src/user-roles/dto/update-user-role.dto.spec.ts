import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateUserRoleDto } from './update-user-role.dto';

describe('UpdateUserRoleDto', () => {
  it('rejects an empty role name', async () => {
    const dto = plainToInstance(UpdateUserRoleDto, { name: '' });
    const errors = await validate(dto);
    expect(errors.some((error) => error.property === 'name')).toBe(true);
  });
});
