import type { Email } from './email.service.js';

export interface EmailContent {
  to: string;
  /** Also the subject. */
  title: string;
  message: string;
  /** A small table of label and value. */
  rows?: [string, string][];
  button: { label: string; url: string };
  /** Says why this email came. */
  footer: { text: string; link?: { label: string; url: string } };
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Names are typed by people, also by others in a family vault. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

const INK = '#1c1917';
const MUTED = '#57534d';
const LINE = '1px solid #e7e5e4';

function table(rows: [string, string][]): string {
  const cells = rows.map(
    ([label, value]) =>
      `<tr><td style="padding:10px 0;color:${MUTED};border-bottom:${LINE}">${escapeHtml(label)}</td><td align="right" style="padding:10px 0;border-bottom:${LINE}">${escapeHtml(value)}</td></tr>`,
  );
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:16px;line-height:24px;color:${INK};border-top:${LINE}">
${cells.join('\n')}
</table>`;
}

/** One column of tables with inline styles, which Gmail and Outlook need. */
export function buildEmail(content: EmailContent): Email {
  const { to, title, message, rows = [], button, footer } = content;
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#f5f5f4">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f4;font-family:Geist,Arial,Helvetica,sans-serif"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;text-align:left">
<tr><td style="padding:28px 28px 0;font-size:20px;line-height:28px;font-weight:500;color:${INK}">ClaimVault</td></tr>
<tr><td style="padding:24px 28px 0;font-size:28px;line-height:34px;font-weight:500;letter-spacing:-0.03em;color:${INK}">${escapeHtml(title)}</td></tr>
<tr><td style="padding:12px 28px 0;font-size:16px;line-height:24px;color:${INK}">${escapeHtml(message)}</td></tr>
${rows.length > 0 ? `<tr><td style="padding:20px 28px 0">${table(rows)}</td></tr>` : ''}
<tr><td style="padding:24px 28px 28px"><a href="${escapeHtml(button.url)}" style="display:block;padding:14px 20px;border-radius:999px;background:#155dfc;color:#ffffff;font-size:16px;line-height:20px;font-weight:500;text-align:center;text-decoration:none">${escapeHtml(button.label)}</a></td></tr>
</table>
<p style="margin:20px 0 0;max-width:460px;font-size:14px;line-height:20px;color:${MUTED}">${escapeHtml(footer.text)}${footer.link ? ` <a href="${escapeHtml(footer.link.url)}" style="color:${MUTED}">${escapeHtml(footer.link.label)}</a>` : ''}</p>
</td></tr></table>
</body>
</html>`;

  const text = [
    title,
    message,
    rows.map(([label, value]) => `${label}: ${value}`).join('\n'),
    `${button.label}: ${button.url}`,
    footer.link
      ? `${footer.text} ${footer.link.label}: ${footer.link.url}`
      : footer.text,
  ]
    .filter(Boolean)
    .join('\n\n');

  return { to, subject: title, html, text };
}
