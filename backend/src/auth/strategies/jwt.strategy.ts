import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { RedisService } from '../../redis/redis.service';

export interface JwtUser {
  userId: string;
  email: string;
  name?: string;
  role: string;
  exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private redisService: RedisService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET')!,
      passReqToCallback: true,
    } as any);
  }

  async validate(req: Request, payload: any): Promise<JwtUser> {
    const userId = payload.userId ?? payload.sub;
    if (userId && await this.redisService.get(`bl_user_${userId}`)) {
      throw new UnauthorizedException('Token was invalidated by a password change');
    }

    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const isBlacklisted = await this.redisService.get(`bl_${token}`);
      if (isBlacklisted) {
        throw new UnauthorizedException('Token is revoked');
      }
    }

    return {
      userId,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      exp: payload.exp,
    };
  }
}
