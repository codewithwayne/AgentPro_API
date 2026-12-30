import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class AuthToken extends Document {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, enum: ['invite', 'password_reset'] })
  type: string;

  // sha256 hash of the raw token; the raw token is only ever in the email link
  @Prop({ required: true, unique: true })
  tokenHash: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ type: Date, default: null })
  usedAt: Date | null;
}

export const AuthTokenSchema = SchemaFactory.createForClass(AuthToken);

// MongoDB auto-deletes expired tokens (TTL index)
AuthTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });