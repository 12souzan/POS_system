import { Body, Controller, Delete, Get, Module, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ListQuery } from '../common/crud.service';
import { PermModule } from '../common/decorators';
import { Payment } from '../database/payment.entity';
import { Product } from '../products/product.entities';
import { Purchase, PurchaseItem } from './purchases.entities';
import { PurchasesService } from './purchases.service';

@Controller('purchases') @PermModule('purchases')
export class PurchasesController {
  constructor(private purchases: PurchasesService) {}
  @Get() list(@Query() q: ListQuery) { return this.purchases.findAll(q); }
  @Get(':id') one(@Param('id', ParseIntPipe) id: number) { return this.purchases.findOne(id); }
  @Post() create(@Body() dto: any, @Req() req: any) { return this.purchases.create(dto, req.user.id); }
  @Patch(':id') update(@Param('id', ParseIntPipe) id: number, @Body() dto: any) { return this.purchases.update(id, dto); }
  @Post(':id/receive') receive(@Param('id', ParseIntPipe) id: number) { return this.purchases.receive(id); }
  @Post(':id/return-items') returnItems(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @Req() req: any) { return this.purchases.returnItems(id, dto, req.user.id); }
  @Post(':id/refunds') refund(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @Req() req: any) { return this.purchases.refund(id, dto, req.user.id); }
  @Post(':id/return') cancel(@Param('id', ParseIntPipe) id: number, @Body() b: { note?: string }) { return this.purchases.cancel(id, b?.note); }
  @Post(':id/payments') pay(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @Req() req: any) { return this.purchases.addPayment(id, dto, req.user.id); }
  @Patch(':id/payments/:pid') editPay(@Param('id', ParseIntPipe) id: number, @Param('pid', ParseIntPipe) pid: number, @Body() dto: any) { return this.purchases.updatePayment(id, pid, dto); }
  @Delete(':id/payments/:pid') delPay(@Param('id', ParseIntPipe) id: number, @Param('pid', ParseIntPipe) pid: number) { return this.purchases.removePayment(id, pid); }
  @Delete(':id') remove(@Param('id', ParseIntPipe) id: number) { return this.purchases.remove(id); }
}

@Module({
  imports: [TypeOrmModule.forFeature([Purchase, PurchaseItem, Payment, Product])],
  controllers: [PurchasesController],
  providers: [PurchasesService],
})
export class PurchasesModule {}
