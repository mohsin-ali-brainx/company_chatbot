import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';

// Ported from src/lib/auth/password.ts.
const SALT_ROUNDS = 12;

@Injectable()
export class PasswordService {
  hash(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
  }

  compare(password: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(password, passwordHash);
  }
}