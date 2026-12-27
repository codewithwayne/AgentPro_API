import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  SystemSettings,
  SYSTEM_SETTINGS_KEY,
} from './system-settings.schema';
import { UpdateSystemSettingsDto } from './dto/update-system-settings.dto';

@Injectable()
export class SystemSettingsService {
  constructor(
    @InjectModel(SystemSettings.name)
    private readonly settingsModel: Model<SystemSettings>,
  ) {}

  /**
   * Returns the singleton settings doc, creating it with schema defaults
   * on first access. Safe under concurrent first-requests.
   */
  async get(): Promise<SystemSettings> {
    const existing = await this.settingsModel
      .findOne({ key: SYSTEM_SETTINGS_KEY })
      .exec();
    if (existing) return existing;

    try {
      return await this.settingsModel
        .findOneAndUpdate(
          { key: SYSTEM_SETTINGS_KEY },
          { $setOnInsert: { key: SYSTEM_SETTINGS_KEY } },
          { new: true, upsert: true, setDefaultsOnInsert: true },
        )
        .exec();
    } catch (err) {
      // Two concurrent upserts: one wins, the other hits the unique index.
      if (err?.code === 11000) {
        const doc = await this.settingsModel
          .findOne({ key: SYSTEM_SETTINGS_KEY })
          .exec();
        if (doc) return doc;
      }
      throw err;
    }
  }

  async update(dto: UpdateSystemSettingsDto): Promise<SystemSettings> {
    // Ensure the doc exists (with defaults) before patching
    await this.get();

    const updated = await this.settingsModel
      .findOneAndUpdate(
        { key: SYSTEM_SETTINGS_KEY },
        { $set: dto },
        { new: true },
      )
      .exec();

    return updated!;
  }
}