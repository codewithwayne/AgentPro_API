import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Assignment extends Document {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Job', required: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Candidate', required: true })
  candidateId: Types.ObjectId;

  // Current stage - must be one of the stages defined in the job
  @Prop({ required: true })
  currentStage: string;

  // History of stage changes
  @Prop({
    type: [{
      stage: { type: String, required: true },
      changedAt: { type: Date, required: true },
      note: { type: String },
    }],
    default: [],
  })
  stageHistory: Array<{
    stage: string;
    changedAt: Date;
    note?: string;
  }>;

  // Optional notes about the assignment
  @Prop()
  notes?: string;
}

export const AssignmentSchema = SchemaFactory.createForClass(Assignment);

// Indexes
AssignmentSchema.index({ companyId: 1, candidateId: 1, jobId: 1 }, { unique: true });
AssignmentSchema.index({ companyId: 1, currentStage: 1 });
