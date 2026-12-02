import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../users/users.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(cfg: ConfigService, private users: UsersService) {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), secretOrKey: cfg.getOrThrow('JWT_SECRET') });
  }
  async validate(payload: { sub: number }) {
    const user = await this.users.findOne(payload.sub).catch(() => null);
    if (!user || !user.isActive) throw new UnauthorizedException();
    return { ...user, permissions: user.role?.permissions ?? [] };
  }
}
