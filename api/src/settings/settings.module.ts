import { Body, Controller, Get, Injectable, Module, Put } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Column, Entity, Repository } from 'typeorm';
import { AppBaseEntity } from '../common/base.entity';
import { Public, PermModule } from '../common/decorators';

export const DEFAULT_SETTINGS = { companyName: 'Electra Lebanon', phone: '03054335', email: 'electralebanon@gmail.com', address: 'Deir Al Zehrani' };

/** One single row: shop name, contact details and logo (stored as a small data-URL image). */
@Entity('settings')
export class Setting extends AppBaseEntity {
  @Column({ default: 'My Shop' }) companyName: string;
  @Column({ nullable: true }) phone: string;
  @Column({ nullable: true }) email: string;
  @Column({ type: 'text', nullable: true }) address: string;
  @Column({ type: 'text', nullable: true }) logo: string;
}

@Injectable()
export class SettingsService {
  constructor(@InjectRepository(Setting) private repo: Repository<Setting>) {}

  async get() {
    const s = await this.repo.findOne({ where: {}, order: { id: 'ASC' } });
    return s ?? this.repo.save(this.repo.create(DEFAULT_SETTINGS));
  }
  async update(dto: Partial<Setting>) {
    const s = await this.get();
    const { companyName, phone, email, address, logo } = dto;
    Object.assign(s, { companyName: companyName || s.companyName, phone, email, address, logo });
    return this.repo.save(s);
  }
}

@Controller('settings') @PermModule('settings')
export class SettingsController {
  constructor(private settings: SettingsService) {}
  /** Public: the login page and printed invoices need the name/logo. */
  @Public() @Get() get() { return this.settings.get(); }
  @Put() update(@Body() dto: any) { return this.settings.update(dto); }
}

@Module({
  imports: [TypeOrmModule.forFeature([Setting])],
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
