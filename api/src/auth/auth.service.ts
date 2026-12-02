import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';

@Injectable()
export class AuthService {
  constructor(private users: UsersService, private jwt: JwtService) {}

  async login(email: string, password: string) {
    const user = await this.users.findByEmailWithPassword(email ?? '');
    if (!user || !user.isActive || !(await bcrypt.compare(password ?? '', user.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return { accessToken: this.jwt.sign({ sub: user.id }), user: this.publicUser(user) };
  }

  publicUser(u: any) {
    return {
      id: u.id, name: u.name, email: u.email, roleName: u.role?.name,
      permissions: u.role?.permissions ?? [],
    };
  }
}
