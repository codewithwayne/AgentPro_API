import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { createHash, randomBytes } from 'crypto';
import { AuthToken } from './auth-token.schema';

export type AuthTokenType = 'invite' | 'password_reset';

@Injectable()
export class AuthTokensService {
  constructor(
    @InjectModel(AuthToken.name) private tokenModel: Model<AuthToken>,
  ) {}

  private hash(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  async issue(
    userId: string | Types.ObjectId,
    type: AuthTokenType,
    expiryHours: number,
  ): Promise<string> {
    await this.tokenModel
      .deleteMany({ userId, type, usedAt: null })
      .exec();

    const raw = randomBytes(32).toString('hex');
    const tokenHash = this.hash(raw);
    const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000);

    await this.tokenModel.create({ userId, type, tokenHash, expiresAt });
    return raw;
  }

  /**
   * Returns the token doc only if it is still valid (not used, not expired).
   * Use this when you only care "is this token valid yes/no".
   */
  async verify(raw: string, type: AuthTokenType): Promise<AuthToken | null> {
    const tokenHash = this.hash(raw);
    return this.tokenModel
      .findOne({
        tokenHash,
        type,
        usedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .exec();
  }

  /**
   * Returns the raw token doc regardless of state (used / expired / valid).
   * Use this when you need to distinguish "already used" vs "expired" vs "invalid".
   */
  async findByRawToken(
    raw: string,
    type: AuthTokenType,
  ): Promise<AuthToken | null> {
    if (!raw) return null;
    const tokenHash = this.hash(raw);
    return this.tokenModel.findOne({ tokenHash, type }).exec();
  }

  async consume(token: AuthToken): Promise<void> {
    await this.tokenModel
      .updateOne({ _id: token._id }, { $set: { usedAt: new Date() } })
      .exec();
  }

  async deleteForUsers(userIds: (string | Types.ObjectId)[]): Promise<void> {
    if (!userIds.length) return;
    await this.tokenModel.deleteMany({ userId: { $in: userIds } }).exec();
  }
}