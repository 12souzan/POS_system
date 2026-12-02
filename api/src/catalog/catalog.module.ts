import { Controller, Injectable, Module } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseCrudController } from '../common/crud.controller';
import { CrudService } from '../common/crud.service';
import { PermModule } from '../common/decorators';
import { Brand, Category, Unit } from './catalog.entities';

@Injectable() export class CategoriesService extends CrudService<Category> {
  constructor(@InjectRepository(Category) r: Repository<Category>) { super(r, ['name'], ['parent']); }
}
@Injectable() export class BrandsService extends CrudService<Brand> {
  constructor(@InjectRepository(Brand) r: Repository<Brand>) { super(r, ['title']); }
}
@Injectable() export class UnitsService extends CrudService<Unit> {
  constructor(@InjectRepository(Unit) r: Repository<Unit>) { super(r, ['unitCode', 'unitName']); }
}

@Controller('categories') @PermModule('category')
export class CategoriesController extends BaseCrudController<Category> { constructor(s: CategoriesService) { super(s); } }
@Controller('brands') @PermModule('brand')
export class BrandsController extends BaseCrudController<Brand> { constructor(s: BrandsService) { super(s); } }
@Controller('units') @PermModule('unit')
export class UnitsController extends BaseCrudController<Unit> { constructor(s: UnitsService) { super(s); } }

@Module({
  imports: [TypeOrmModule.forFeature([Category, Brand, Unit])],
  controllers: [CategoriesController, BrandsController, UnitsController],
  providers: [CategoriesService, BrandsService, UnitsService],
})
export class CatalogModule {}
