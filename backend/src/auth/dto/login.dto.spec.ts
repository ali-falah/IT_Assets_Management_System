import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto } from './login.dto';

describe('LoginDto', () => {
  it('accepts the rememberMe option used by the frontend', async () => {
    const dto = plainToInstance(LoginDto, {
      email: 'admin@example.com',
      password: 'password',
      rememberMe: false,
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
  });
});
