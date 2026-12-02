import { Brand, Category, Unit } from '../catalog/catalog.entities';
import { Customer, Supplier } from '../partners/partners.entities';
import { Product } from '../products/product.entities';
import { Proposal } from '../proposals/proposals.module';
import { Purchase, PurchaseItem } from '../purchases/purchases.entities';
import { Sale, SaleItem } from '../sales/sales.entities';
import { Setting } from '../settings/settings.module';
import { Role } from '../users/role.entity';
import { User } from '../users/user.entity';
import { ItemReturn } from './item-return.entity';
import { Payment } from './payment.entity';

export const entities = [
  Role, User, Category, Brand, Unit, Customer, Supplier, Product,
  Sale, SaleItem, Purchase, PurchaseItem, Payment, ItemReturn, Proposal, Setting,
];
