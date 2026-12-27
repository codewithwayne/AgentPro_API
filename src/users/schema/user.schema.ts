import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class User extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Company', default: null, index: true })
  companyId: Types.ObjectId | null;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true, lowercase: true })
  email: string;

  @Prop({ required: true })
  phone: string;

  // Null until the invite is accepted (invited users have no password yet)
  @Prop({ type: String, default: null })
  password: string | null;

  @Prop({ required: true, enum: ['superadmin', 'admin', 'director', 'agent'] })
  role: string;

  @Prop({ required: true, enum: ['invited', 'active', 'disabled'], default: 'invited' })
  status: string;

  @Prop({ type: String, default: null })
  superadminCode: string | null;

  @Prop({ type: Date, default: null })
  lastSignIn: Date | null;

  @Prop({ type: Date, default: null })
  lastLogOut: Date | null;
}

export const UserSchema = SchemaFactory.createForClass(User);

// One email per company. Superadmins (companyId = null) are unique among themselves.
UserSchema.index({ companyId: 1, email: 1 }, { unique: true });