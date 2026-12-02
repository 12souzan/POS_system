import { Controller } from '@nestjs/common';
import { BaseCrudController } from '../common/crud.controller';
import { PermModule } from '../common/decorators';
import { Role } from './role.entity';
import { User } from './user.entity';
import { RolesService, UsersService } from './users.service';

@Controller('users') @PermModule('users')
export class UsersController extends BaseCrudController<User> {
  constructor(service: UsersService) { super(service); }
}

@Controller('roles') @PermModule('roles')
export class RolesController extends BaseCrudController<Role> {
  constructor(service: RolesService) { super(service); }
}
