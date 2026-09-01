import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true, collection: 'stage_templates' })
export class StageTemplate extends Document {
  // Stable slug used in API requests, e.g. 'overseas', 'domestic', 'office', 'custom'
  @Prop({ type: String, required: true, unique: true, index: true })
  key: string;

  // Human display name shown in the picker
  @Prop({ type: String, required: true })
  name: string;

  // One-line description shown as helper text in the picker
  @Prop({ type: String, required: true })
  description: string;

  // Ordered list of stage names. Empty for the 'custom' sentinel.
  @Prop({ type: [String], default: [] })
  stages: string[];

  // Exactly one template should have this set to true — used as the
  // fallback when a client does not pass stageChoice.
  @Prop({ type: Boolean, default: false })
  isDefault: boolean;

  // True only for the 'custom' sentinel. Its stages array is empty;
  // the frontend uses this flag to render the free-form editor.
  @Prop({ type: Boolean, default: false })
  isCustom: boolean;

  // Stable ordering for the picker UI
  @Prop({ type: Number, default: 0 })
  sortOrder: number;
}

export const StageTemplateSchema = SchemaFactory.createForClass(StageTemplate);

// Helpful secondary index for listing templates in display order
StageTemplateSchema.index({ sortOrder: 1 });
