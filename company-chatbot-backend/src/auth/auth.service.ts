import {
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  COMPANY_MODEL,
  type CompanyDocument,
} from '../database/schemas/company.schema';
import { USER_MODEL, type UserDocument } from '../database/schemas/user.schema';
import {
  getDatabaseErrorMessage,
  isDatabaseConnectionError,
  isDuplicateKeyError,
} from '../database/db-error.util';
import { VectorStoreService } from '../openai/vector-store.service';
import { generateEmbedKey } from '../widget/embed.util';
import { PasswordService } from './password.service';
import { toAuthResponse } from './auth.serializer';
import type { JwtPayload } from '../common/types/jwt-payload';
import type { AuthResponse, AuthResponseWithToken } from '../common/types/dto';
import type { LoginInput, RegisterInput } from '../validation/auth.schema';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectModel(COMPANY_MODEL)
    private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(USER_MODEL) private readonly userModel: Model<UserDocument>,
    private readonly jwt: JwtService,
    private readonly vectorStore: VectorStoreService,
    private readonly password: PasswordService,
  ) {}

  private sign(user: UserDocument, company: CompanyDocument): string {
    const payload: JwtPayload = {
      userId: user._id.toString(),
      companyId: company._id.toString(),
      email: user.email,
    };
    return this.jwt.sign(payload);
  }

  async register(input: RegisterInput): Promise<AuthResponseWithToken> {
    const { companyName, email, password } = input;
    try {
      const existing = await this.userModel.findOne({ email });
      if (existing) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }

      const openaiVectorStoreId =
        await this.vectorStore.createCompanyVectorStore(companyName);
      const company = await this.companyModel.create({
        name: companyName,
        openaiVectorStoreId,
        embedKey: generateEmbedKey(),
      });

      const passwordHash = await this.password.hash(password);
      let user: UserDocument;
      try {
        user = await this.userModel.create({
          companyId: company._id,
          email,
          passwordHash,
        });
      } catch (createError) {
        // The findOne-then-create above is a TOCTOU; a concurrent register with
        // the same email can still race past it and hit the unique index.
        if (isDuplicateKeyError(createError)) {
          throw new ConflictException(
            'An account with this email already exists',
          );
        }
        throw createError;
      }

      return {
        token: this.sign(user, company),
        ...toAuthResponse(user, company),
      };
    } catch (error) {
      throw this.mapError(error, 'Register', 'Unable to create account');
    }
  }

  async login(input: LoginInput): Promise<AuthResponseWithToken> {
    const { email, password } = input;
    try {
      const user = await this.userModel.findOne({ email });
      if (!user) {
        throw new UnauthorizedException('Invalid email or password');
      }
      const ok = await this.password.compare(password, user.passwordHash);
      if (!ok) {
        throw new UnauthorizedException('Invalid email or password');
      }
      const company = await this.companyModel.findById(user.companyId);
      if (!company) {
        throw new NotFoundException('Company not found for this account');
      }
      return {
        token: this.sign(user, company),
        ...toAuthResponse(user, company),
      };
    } catch (error) {
      throw this.mapError(error, 'Login', 'Unable to log in');
    }
  }

  async me(payload: JwtPayload): Promise<AuthResponse> {
    try {
      const user = await this.userModel.findById(payload.userId);
      if (!user || user.companyId.toString() !== payload.companyId) {
        throw new UnauthorizedException('Unauthorized');
      }
      const company = await this.companyModel.findById(payload.companyId);
      if (!company) {
        throw new NotFoundException('Company not found');
      }
      return toAuthResponse(user, company);
    } catch (error) {
      throw this.mapError(error, 'Me', 'Unable to fetch session');
    }
  }

  // Let explicit HTTP errors through; map a down DB to 503; everything else 500.
  private mapError(
    error: unknown,
    context: string,
    fallback: string,
  ): HttpException {
    if (error instanceof HttpException) {
      return error;
    }
    this.logger.error(
      `${context} error: ${error instanceof Error ? error.message : String(error)}`,
    );
    if (isDatabaseConnectionError(error)) {
      return new ServiceUnavailableException(getDatabaseErrorMessage());
    }
    return new InternalServerErrorException(fallback);
  }
}
