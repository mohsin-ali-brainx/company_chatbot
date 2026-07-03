import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Guards dashboard routes. On failure Passport throws 401; AllExceptionsFilter
// maps it to `{ error: 'Unauthorized' }`.
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}