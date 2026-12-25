import { applyDecorators } from '@nestjs/common';
import { IsString, Matches, ValidateBy } from 'class-validator';
import { todayInIndia } from './dates.js';

export function IsNotFutureDate(): PropertyDecorator {
  return ValidateBy({
    name: 'isNotFutureDate',
    validator: {
      // ISO dates sort correctly as plain text.
      validate: (value) => typeof value === 'string' && value <= todayInIndia(),
      defaultMessage: () => '$property cannot be in the future',
    },
  });
}

/** An amount that fits a DECIMAL(12, 2) column. Use with moneyToString. */
export function IsMoney(): PropertyDecorator {
  return applyDecorators(
    IsString({ message: '$property must be a number or decimal string' }),
    Matches(/^\d{1,10}(\.\d{1,2})?$/, {
      message:
        '$property must be a non-negative amount with up to 10 whole digits and 2 decimal places (e.g. "45999.50")',
    }),
  );
}
