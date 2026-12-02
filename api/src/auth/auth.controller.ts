import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { Public } from '../common/decorators';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public() @Post('login')
  login(@Body() body: { email: string; password: string }) { return this.auth.login(body.email, body.password); }

  @Get('me')
  me(@Req() req: any) { return this.auth.publicUser(req.user); }
}
