import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { RedisService } from '../redis/redis.service';
import { UsersService } from '../users/users.service';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private redisService: RedisService,
  ) {}

  async validateUser(identifier: string, pass: string): Promise<any> {
    const normalizedIdentifier = identifier?.trim() || '';
    let user = await this.usersService.findByEmailWithPassword(normalizedIdentifier.toLowerCase());
    if (!user) {
      user = await this.usersService.findByNameWithPassword(normalizedIdentifier);
    }
    if (!user || user.isActive === false) {
      return null;
    }
    if (!user.passwordHash || !(await bcrypt.compare(pass, user.passwordHash))) {
      return null;
    }

    const roleName = user.role?.name ?? user.role;
    if (roleName === 'employee') {
      throw new UnauthorizedException('Employees do not have system access');
    }

    const { passwordHash: _passwordHash, ...result } = user;
    return result;
  }

  async login(user: any, rememberMe: boolean = false) {
    const roleName = user.role?.name ?? user.role ?? 'viewer';
    const payload = {
      sub: user.id,
      userId: user.id,
      email: user.email,
      name: user.name,
      role: roleName,
    };

    const signOptions: JwtSignOptions = rememberMe ? { expiresIn: '30d' } : {};
    await this.redisService.del(`bl_user_${user.id}`);
    return {
      access_token: this.jwtService.sign(payload, signOptions),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: roleName,
      },
    };
  }

  async logout(token: string, expiresIn?: number) {
    if (!expiresIn) return;
    const ttl = expiresIn - Math.floor(Date.now() / 1000);
    if (ttl > 0) {
      await this.redisService.set(`bl_${token}`, 'true', ttl);
    }
  }
}
