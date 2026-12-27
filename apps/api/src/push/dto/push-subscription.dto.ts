import { Type } from 'class-transformer';
import {
  IsNotEmptyObject,
  IsString,
  Matches,
  MaxLength,
  registerDecorator,
  ValidateNested,
} from 'class-validator';

/**
 * The browser makers' own push services. We send requests to this address, so
 * without this list anyone could aim our server at a private one.
 */
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'jmt17.google.com',
  'push.services.mozilla.com',
  'notify.windows.com',
  'push.apple.com',
];

export function isPushEndpoint(value: unknown): boolean {
  if (typeof value !== 'string' || !URL.canParse(value)) return false;
  const { protocol, hostname, port, username, password } = new URL(value);
  return (
    protocol === 'https:' &&
    !port &&
    !username &&
    !password &&
    PUSH_HOSTS.some(
      (host) => hostname === host || hostname.endsWith(`.${host}`),
    )
  );
}

function IsPushEndpoint(): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name: 'isPushEndpoint',
      target: target.constructor,
      propertyName: propertyName as string,
      options: { message: 'endpoint must be a known push service' },
      validator: { validate: isPushEndpoint },
    });
}

/** One device that is already known. */
export class PushDeviceDto {
  @IsString()
  @MaxLength(1000)
  endpoint!: string;
}

class PushKeysDto {
  /** 65 bytes in base64url. */
  @Matches(/^[\w-]{87}=?$/)
  p256dh!: string;

  /** 16 bytes in base64url. */
  @Matches(/^[\w-]{22}(==)?$/)
  auth!: string;
}

/** What the browser's PushSubscription holds. */
export class PushSubscriptionDto {
  @MaxLength(1000)
  @IsPushEndpoint()
  endpoint!: string;

  @IsNotEmptyObject()
  @ValidateNested()
  @Type(() => PushKeysDto)
  keys!: PushKeysDto;
}
