import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  ValidateIf,
} from 'class-validator';
import { REMINDER_DAYS } from '../reminder-days.js';

/** Left out means unchanged. null is refused, unlike with IsOptional. */
const IfGiven = () => ValidateIf((_, value) => value !== undefined);

export class ReminderSettingsDto {
  @IfGiven()
  @IsBoolean()
  remindByEmail?: boolean;

  @IfGiven()
  @IsArray()
  @ArrayUnique()
  @IsIn(REMINDER_DAYS, { each: true })
  reminderDays?: number[];
}
