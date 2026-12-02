import { Body, Controller, Delete, Get, Module, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ListQuery } from '../common/crud.service';
import { PermModule } from '../common/decorators';
import { Payment } from '../database/payment.entity';
import { Customer } from '../partners/partners.entities';
import { Product } from '../products/product.entities';
import { Sale, SaleItem } from './sales.entities';
import { SalesService } from './sales.service';

@Controller('sales') @PermModule('sales')
export class SalesController {
  constructor(private sales: SalesService) {}
  @Get() list(@Query() q: ListQuery) { return this.sales.findAll(q); }
  @Get('export/lines') exportLines() { return this.sales.exportLines(); }
  @Get(':id') one(@Param('id', ParseIntPipe) id: number) { return this.sales.findOne(id); }
  @Post() create(@Body() dto: any, @Req() req: any) { return this.sales.create(dto, req.user.id); }
  @Post('import') import(@Body() b: { rows: any[]; adjustStock?: boolean }, @Req() req: any) { return this.sales.importRows(b.rows ?? [], !!b.adjustStock, req.user.id); }
  @Patch(':id') update(@Param('id', ParseIntPipe) id: number, @Body() dto: any) { return this.sales.updateNote(id, dto); }
  @Post(':id/payments') pay(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @Req() req: any) { return this.sales.addPayment(id, dto, req.user.id); }
  @Patch(':id/payments/:pid') editPay(@Param('id', ParseIntPipe) id: number, @Param('pid', ParseIntPipe) pid: number, @Body() dto: any) { return this.sales.updatePayment(id, pid, dto); }
  @Delete(':id/payments/:pid') delPay(@Param('id', ParseIntPipe) id: number, @Param('pid', ParseIntPipe) pid: number) { return this.sales.removePayment(id, pid); }
  @Post(':id/return-items') returnItems(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @Req() req: any) { return this.sales.returnItems(id, dto, req.user.id); }
  @Post(':id/refunds') refund(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @Req() req: any) { return this.sales.refund(id, dto, req.user.id); }
  @Post(':id/return') cancel(@Param('id', ParseIntPipe) id: number, @Body() b: { note?: string }) { return this.sales.cancel(id, b?.note); }
  @Delete(':id') remove(@Param('id', ParseIntPipe) id: number) { return this.sales.remove(id); }
}

@Module({
  imports: [TypeOrmModule.forFeature([Sale, SaleItem, Payment, Product, Customer])],
  controllers: [SalesController],
  providers: [SalesService],
})
export class SalesModule {}
