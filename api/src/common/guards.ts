import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC, MODULE_KEY } from './decorators';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) { super(); }
  canActivate(ctx: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    return isPublic ? true : super.canActivate(ctx);
  }
}

const ACTION: Record<string, string> = { GET: 'index', POST: 'add', PATCH: 'edit', PUT: 'edit', DELETE: 'delete' };

/** Permission names follow the old system: "products-index", "sales-add", ... */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    const module = this.reflector.get<string>(MODULE_KEY, ctx.getClass());
    if (!module) return true;
    const req = ctx.switchToHttp().getRequest();
    const perms: string[] = req.user?.permissions ?? [];
    if (perms.includes('*')) return true;
    if (perms.includes(`${module}-${ACTION[req.method] ?? 'index'}`)) return true;
    throw new ForbiddenException('You do not have permission to do this');
  }
}
