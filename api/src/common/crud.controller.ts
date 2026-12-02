import { Body, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { CrudService, ListQuery } from './crud.service';

/** Inherit this to get list/get/create/update/delete endpoints for free. */
export abstract class BaseCrudController<T extends { id: number }> {
  constructor(protected readonly service: CrudService<T>) {}

  @Get() list(@Query() q: ListQuery) { return this.service.findAll(q); }
  @Get(':id') one(@Param('id', ParseIntPipe) id: number) { return this.service.findOne(id); }
  @Post() create(@Body() dto: any) { return this.service.create(dto); }
  @Patch(':id') update(@Param('id', ParseIntPipe) id: number, @Body() dto: any) { return this.service.update(id, dto); }
  @Delete(':id') remove(@Param('id', ParseIntPipe) id: number) { return this.service.remove(id); }
}
