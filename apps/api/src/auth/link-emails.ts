import { type EmailContent } from '../email/email-layout.js';
import { EmailLinkPurpose } from '../generated/prisma/enums.js';

const HOUR = 60 * 60 * 1000;

interface LinkEmail {
  /** The page of the web app that the link opens. */
  page: string;
  /** How long the link works, in milliseconds. */
  lifetime: number;
  content: Omit<EmailContent, 'to' | 'button'> & { buttonLabel: string };
}

export const LINK_EMAILS: Record<EmailLinkPurpose, LinkEmail> = {
  CONFIRM_EMAIL: {
    page: '/confirm-email',
    lifetime: 7 * 24 * HOUR,
    content: {
      title: 'Confirm your email for ClaimVault',
      message:
        'Confirm that this address is yours, and we’ll email you before a warranty ends. The link works for 7 days.',
      buttonLabel: 'Confirm email',
      footer: {
        text: 'Someone used this address to create a ClaimVault account. If it wasn’t you, ignore this email and you won’t get any reminders.',
      },
    },
  },
  // A short life, because whoever has this link can take over the account.
  RESET_PASSWORD: {
    page: '/reset-password',
    lifetime: HOUR,
    content: {
      title: 'Choose a new ClaimVault password',
      message:
        'Use this link to choose a new password. It works once, for 1 hour. You’ll be signed out on all your devices.',
      buttonLabel: 'Choose a new password',
      footer: {
        text: 'Someone asked for this at the sign-in page. If it wasn’t you, ignore this email. Your password stays the same.',
      },
    },
  },
};
