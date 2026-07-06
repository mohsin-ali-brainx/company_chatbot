import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RateLimitService } from '../ratelimit/rate-limit.service';
import {
  LOGIN_RATE_LIMIT_MAX,
  LOGIN_RATE_LIMIT_WINDOW_MS,
  REGISTER_RATE_LIMIT_MAX,
  REGISTER_RATE_LIMIT_WINDOW_MS,
} from '../shared/constants';
import { loginSchema, registerSchema } from '../validation/auth.schema';
import type { LoginInput, RegisterInput } from '../validation/auth.schema';
import type { JwtPayload } from '../common/types/jwt-payload';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly rateLimit: RateLimitService,
  ) {}

  // Keyed by IP: credential stuffing / brute force is unthrottled otherwise, and
  // register additionally spins up an OpenAI vector store per call (cost + orphan
  // risk), so both routes get a bucket even before touching the DB.
  private assertNotRateLimited(
    key: string,
    limit: number,
    windowMs: number,
  ): void {
    const rl = this.rateLimit.check(key, limit, windowMs);
    if (!rl.allowed) {
      throw new HttpException(
        'Too many attempts. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  @Post('register')
  @HttpCode(201)
  register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Req() req: Request,
  ) {
    this.assertNotRateLimited(
      `auth-register:${req.ip}`,
      REGISTER_RATE_LIMIT_MAX,
      REGISTER_RATE_LIMIT_WINDOW_MS,
    );
    return this.auth.register(body);
  }

  @Post('login')
  @HttpCode(200)
  login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
  ) {
    this.assertNotRateLimited(
      `auth-login:${req.ip}`,
      LOGIN_RATE_LIMIT_MAX,
      LOGIN_RATE_LIMIT_WINDOW_MS,
    );
    return this.auth.login(body);
  }

  // Bearer auth is stateless — logout is a client-side token discard. Kept for
  // API compatibility with the current frontend which calls it.
  @Post('logout')
  @HttpCode(200)
  logout() {
    return { success: true };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: JwtPayload) {
    return this.auth.me(user);
  }
}
