import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { DataSource, Repository } from 'typeorm';
import { Customer } from '../partners/partners.entities';
import { SettingsService } from '../settings/settings.module';
import { Role } from '../users/role.entity';
import { User } from '../users/user.entity';
import { ensureUnits } from './defaults';

/** Runs on every start; only creates data when the tables are empty. */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private log = new Logger('Seed');
  constructor(
    private cfg: ConfigService,
    private settings: SettingsService,
    @InjectDataSource() private ds: DataSource,
    @InjectRepository(Role) private roles: Repository<Role>,
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(Customer) private customers: Repository<Customer>,
  ) {}

  async onApplicationBootstrap() {
    if ((await this.roles.count()) === 0) {
      await this.roles.save([
        { name: 'Admin', description: 'Full access', permissions: ['*'] },
        {
          name: 'Staff', description: 'Sales and customers only',
          permissions: ['products-index', 'sales-index', 'sales-add', 'customers-index', 'customers-add',
            'category-index', 'brand-index', 'unit-index', 'proposals-index', 'proposals-add'],
        },
      ]);
    }
    if ((await this.users.count()) === 0) {
      const admin = await this.roles.findOneBy({ name: 'Admin' });
      const email = this.cfg.get('ADMIN_EMAIL', 'admin@admin.com');
      await this.users.save(this.users.create({
        name: 'Administrator', email, roleId: admin.id,
        password: await bcrypt.hash(this.cfg.get('ADMIN_PASSWORD', 'admin123'), 10),
      }));
      this.log.log(`Created admin user ${email}`);
    }
    if ((await this.customers.count()) === 0) await this.customers.save({ name: 'Walk-in Customer' });
    await ensureUnits(this.ds);
    await this.settings.get(); // creates the settings row
  }
}
