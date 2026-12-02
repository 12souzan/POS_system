import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { CrudService } from '../common/crud.service';
import { Role } from './role.entity';
import { User } from './user.entity';

@Injectable()
export class UsersService extends CrudService<User> {
  constructor(@InjectRepository(User) repo: Repository<User>) {
    super(repo, ['name', 'email'], ['role']);
  }
  async create(dto: any) {
    if (!dto.password || dto.password.length < 6) throw new BadRequestException('Password must be at least 6 characters');
    dto.password = await bcrypt.hash(dto.password, 10);
    const u: any = await super.create(dto);
    delete u.password;
    return u;
  }
  async update(id: number, dto: any) {
    if (dto.password) dto.password = await bcrypt.hash(dto.password, 10);
    else delete dto.password;
    delete dto.role;
    return super.update(id, dto);
  }
  findByEmailWithPassword(email: string) {
    return this.repo.createQueryBuilder('u').addSelect('u.password').leftJoinAndSelect('u.role', 'role')
      .where('LOWER(u.email) = LOWER(:email)', { email }).getOne();
  }
}

@Injectable()
export class RolesService extends CrudService<Role> {
  constructor(@InjectRepository(Role) repo: Repository<Role>) { super(repo, ['name']); }
}
