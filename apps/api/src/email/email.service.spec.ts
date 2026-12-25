import { ConfigService } from '@nestjs/config';
import { EmailRefusedError, EmailService } from './email.service.js';

const email = {
  to: 'a@example.com',
  subject: 'Hi',
  html: '<p>Hi</p>',
  text: 'Hi',
};
const service = () =>
  new EmailService(
    new ConfigService({
      RESEND_API_KEY: 'test-key',
      EMAIL_FROM: 'CV <cv@x.dev>',
    }),
  );
const answer = (status: number, name = '') => {
  const fake = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify({ name }), { status })),
  );
  vi.stubGlobal('fetch', fake);
  return fake;
};

describe('EmailService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the key that stops duplicates', async () => {
    const fake = answer(200);
    await service().send(email, 'reminder-1');
    const [, init] = fake.mock.calls[0];
    expect(init?.headers).toMatchObject({ 'Idempotency-Key': 'reminder-1' });
    expect(JSON.parse(init?.body as string)).toEqual({
      from: 'CV <cv@x.dev>',
      ...email,
    });
  });

  it('counts a repeat with other text as sent', async () => {
    answer(409, 'invalid_idempotent_request');
    await expect(service().send(email, 'k')).resolves.toBeUndefined();
  });

  it.each([400, 403, 422])('gives up after %i', async (status) => {
    answer(status);
    await expect(service().send(email, 'k')).rejects.toThrow(EmailRefusedError);
  });

  it.each([401, 409, 429, 500])(
    'can be tried again after %i',
    async (status) => {
      answer(status);
      const error = await service()
        .send(email, 'k')
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(EmailRefusedError);
    },
  );
});
