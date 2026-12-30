import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export interface StageDocumentRequirement {
  type: string;
  label: string;
  stage?: string | null;
  required?: boolean;
}

@Schema({ timestamps: true, collection: 'stage_templates' })
export class StageTemplate extends Document {
  @Prop({ type: String, required: true, unique: true, index: true })
  key: string;

  @Prop({ type: String, required: true })
  name: string;

  @Prop({ type: String, required: true })
  description: string;

  @Prop({ type: [String], default: [] })
  stages: string[];

  @Prop({
    type: [
      {
        type: { type: String, required: true },
        label: { type: String, required: true },
        stage: { type: String, default: null },
        required: { type: Boolean, default: true },
      },
    ],
    default: [],
  })
  documentRequirements: StageDocumentRequirement[];

  @Prop({ type: Boolean, default: false })
  isDefault: boolean;

  @Prop({ type: Boolean, default: false })
  isCustom: boolean;

  @Prop({ type: Number, default: 0 })
  sortOrder: number;
}

export const StageTemplateSchema = SchemaFactory.createForClass(StageTemplate);
StageTemplateSchema.index({ sortOrder: 1 });