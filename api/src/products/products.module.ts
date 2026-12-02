import { Body, Controller, Get, Module, Param, ParseIntPipe, Post } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseCrudController } from '../common/crud.controller';
import { PermModule } from '../common/decorators';
import { productPriceLog } from '../common/pricing';
import { Product } from './product.entities';
import { ProductsService } from './products.service';

@Controller('products') @PermModule('products')
export class ProductsController extends BaseCrudController<Product> {
  constructor(private products: ProductsService, @InjectRepository(Product) private repo: Repository<Product>) { super(products); }
  /** POST /products/import { rows: [{code,name,category,brand,unit,cost,price,qty,alert_quantity}] } */
  @Post('import') import(@Body() b: { rows: any[] }) { return this.products.importRows(b.rows ?? []); }
  /** Who bought this product and at which price (newest first). */
  @Get(':id/price-log') priceLog(@Param('id', ParseIntPipe) id: number) { return productPriceLog(this.repo.manager, id); }
}

@Module({
  imports: [TypeOrmModule.forFeature([Product])],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService, TypeOrmModule],
})
export class ProductsModule {}
