import { ConfigService } from '@nestjs/config';
import { generateVAPIDKeys, sendNotification, WebPushError } from 'web-push';
import { isPushEndpoint } from './dto/push-subscription.dto.js';
import {
  PushGoneError,
  PushRefusedError,
  PushService,
} from './push.service.js';

vi.mock('web-push', async (original) => ({
  ...(await original<object>()),
  sendNotification: vi.fn(),
}));

const keys = generateVAPIDKeys();
const service = (env: object = {}) =>
  new PushService(
    new ConfigService({
      VAPID_PUBLIC_KEY: keys.publicKey,
      VAPID_PRIVATE_KEY: keys.privateKey,
      VAPID_SUBJECT: 'mailto:a@x.dev',
      ...env,
    }) as never,
  );
const target = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/secret',
  p256dh: 'p',
  auth: 'a',
};
const message = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'T',
  body: 'B',
  path: '/dashboard',
};

describe('PushService', () => {
  const send = vi.mocked(sendNotification);
  const answer = (status: number) =>
    send.mockRejectedValue(
      new WebPushError('no', status, {}, 'body', target.endpoint),
    );
  const failure = () =>
    service()
      .send(target, message)
      .then(
        () => null,
        (error: unknown) => error as Error,
      );

  it('sends the message with our keys and a topic push services accept', async () => {
    send.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
    await service().send(target, message);
    const [subscription, payload, options] = send.mock.calls[0];
    expect(subscription).toEqual({
      endpoint: target.endpoint,
      keys: { p256dh: 'p', auth: 'a' },
    });
    expect(JSON.parse(payload as string)).toEqual(message);
    expect(options?.topic).toMatch(/^[\w-]{1,32}$/);
    expect(options?.vapidDetails?.publicKey).toBe(keys.publicKey);
  });

  it.each([403, 404, 410])('knows from %i that a device is gone', async (s) => {
    answer(s);
    expect(await failure()).toBeInstanceOf(PushGoneError);
  });

  it.each([400, 401, 413])('gives up on %i', async (status) => {
    answer(status);
    expect(await failure()).toBeInstanceOf(PushRefusedError);
  });

  it.each([429, 500, 503])('tries again after %i', async (status) => {
    answer(status);
    const error = await failure();
    expect(error).not.toBeInstanceOf(PushGoneError);
    expect(error).not.toBeInstanceOf(PushRefusedError);
    expect(error?.message).not.toContain('secret');
  });

  it('is off without both keys', () => {
    expect(service().publicKey).toBe(keys.publicKey);
    expect(service({ VAPID_PRIVATE_KEY: '' }).publicKey).toBeNull();
    expect(service({ VAPID_PUBLIC_KEY: '' }).publicKey).toBeNull();
  });
});

describe('isPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-pn1p.notify.windows.com/w/?token=abc',
    'https://web.push.apple.com/abc',
  ])('accepts %s', (url) => expect(isPushEndpoint(url)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/x',
    'https://localhost/x',
    'https://169.254.169.254/latest/meta-data',
    'https://fcm.googleapis.com.evil.dev/x',
    'https://evilpush.apple.com.dev/x',
    'https://notpush.apple.com/x',
    'https://fcm.googleapis.com:8443/x',
    'https://me@fcm.googleapis.com/x',
    'nonsense',
    null,
  ])('refuses %s', (url) => expect(isPushEndpoint(url)).toBe(false));
});
