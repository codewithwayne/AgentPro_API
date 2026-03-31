import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class User extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Company', default: null })
  companyId: Types.ObjectId | null;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  email: string;

  @Prop({ required: true })
  phone: string;

  @Prop({ required: true })
  password: string;

  @Prop({ required: true, enum: ['superadmin', 'admin', 'director', 'agent'] })
  role: string;

  @Prop({ type: String,default: null })
  superadminCode: string | null;

  @Prop({ type: Date,default: null })
  lastSignIn: Date;

  @Prop({ default: null })
  lastLogOut: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);