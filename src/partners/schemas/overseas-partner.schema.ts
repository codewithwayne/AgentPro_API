import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class OverseasPartner extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ required: true })
  agencyName: string;

  @Prop({ required: true })
  contactPerson: string;

  @Prop({ required: true })
  phone: string;

  @Prop({ required: true })
  email: string;

  @Prop({ required: true })
  country: string;

  @Prop({ type: [String], default: [] })
  contracts: string[];

  @Prop({ default: true })
  active: boolean;
}

export const OverseasPartnerSchema = SchemaFactory.createForClass(OverseasPartner);