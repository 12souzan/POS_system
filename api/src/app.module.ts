import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { JwtAuthGuard, PermissionsGuard } from './common/guards';
import { DashboardModule } from './dashboard/dashboard.module';
import { entities } from './database/entities';
import { SeedService } from './database/seed.service';
import { PartnersModule } from './partners/partners.module';
import { ProposalsModule } from './proposals/proposals.module';
import { ReportsModule } from './reports/reports.module';
import { UploadsModule } from './uploads/uploads.module';
import { ProductsModule } from './products/products.module';
import { PurchasesModule } from './purchases/purchases.module';
import { SalesModule } from './sales/sales.module';
import { SettingsModule } from './settings/settings.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../.env'] }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (c: ConfigService) => ({
        type: 'postgres',
        host: c.get('DB_HOST', 'localhost'),
        port: +c.get('DB_PORT', 5432),
        username: c.get('DB_USER', 'pos'),
        password: c.get('DB_PASSWORD'),
        database: c.get('DB_NAME', 'pos'),
        entities,
        // Auto-creates tables. For production switch to migrations and set DB_SYNC=false.
        synchronize: c.get('DB_SYNC', 'true') === 'true',
      }),
    }),
    TypeOrmModule.forFeature(entities),
    AuthModule, UsersModule, CatalogModule, PartnersModule, ProductsModule,
    SalesModule, PurchasesModule, DashboardModule, SettingsModule,
    ReportsModule, ProposalsModule, UploadsModule,
  ],
  providers: [
    SeedService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
