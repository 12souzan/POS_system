import { SetMetadata } from '@nestjs/common';
export const IS_PUBLIC = 'isPublic';
export const MODULE_KEY = 'permModule';
/** Skip authentication for a route. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Declare which permission module (e.g. "products") a controller belongs to. */
export const PermModule = (name: string) => SetMetadata(MODULE_KEY, name);
