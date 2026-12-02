import { Controller, Get, Injectable, Module, Param, ParseIntPipe } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseCrudController } from '../common/crud.controller';
import { CrudService, ListQuery } from '../common/crud.service';
import { customerPriceLog, lastPrices } from '../common/pricing';
import { PermModule } from '../common/decorators';
import { Customer, Supplier } from './partners.entities';

const contactFields = ['name', 'email', 'phoneNumber', 'city'];

@Injectable()
export class CustomersService extends CrudService<Customer> {
  constructor(@InjectRepository(Customer) r: Repository<Customer>) { super(r, contactFields); }

  /** Customer list with how many invoices, total billed, paid and still due. */
  async findAll(q: ListQuery) {
    const res = await super.findAll(q);
    const ids = res.data.map((c) => c.id);
    if (!ids.length) return res;
    const stats = await this.repo.query(
      `SELECT "customerId" AS id, COUNT(*)::int AS invoices, COALESCE(SUM("grandTotal"),0)::float AS billed, COALESCE(SUM("paidAmount"),0)::float AS paid
       FROM sales WHERE "saleStatus" NOT IN ('draft','returned') AND "customerId" = ANY($1) GROUP BY "customerId"`, [ids]);
    const map = new Map<number, any>(stats.map((s: any) => [s.id, s]));
    res.data = res.data.map((c: any) => {
      const s = map.get(c.id);
      return { ...c, invoices: s?.invoices ?? 0, billed: s?.billed ?? 0, paid: s?.paid ?? 0, due: Math.round(((s?.billed ?? 0) - (s?.paid ?? 0)) * 100) / 100 };
    });
    return res;
  }
}
@Injectable() export class SuppliersService extends CrudService<Supplier> {
  constructor(@InjectRepository(Supplier) r: Repository<Supplier>) { super(r, contactFields); }
}

@Controller('customers') @PermModule('customers')
export class CustomersController extends BaseCrudController<Customer> {
  constructor(private customers: CustomersService, @InjectRepository(Customer) private repo: Repository<Customer>) { super(customers); }
  /** [{ productId, price, date, invoice }] — what this customer paid last time for each product. */
  @Get(':id/last-prices') last(@Param('id', ParseIntPipe) id: number) { return lastPrices(this.repo.manager, id); }
  /** Every product line sold to this customer (the price log). */
  @Get(':id/price-log') log(@Param('id', ParseIntPipe) id: number) { return customerPriceLog(this.repo.manager, id); }
}
@Controller('suppliers') @PermModule('suppliers')
export class SuppliersController extends BaseCrudController<Supplier> { constructor(s: SuppliersService) { super(s); } }

@Module({
  imports: [TypeOrmModule.forFeature([Customer, Supplier])],
  controllers: [CustomersController, SuppliersController],
  providers: [CustomersService, SuppliersService],
})
export class PartnersModule {}
