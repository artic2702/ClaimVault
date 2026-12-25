import { connection } from 'next/server';

/**
 * Vercel calls this every day between 9:30 and 10:30 in India (vercel.json).
 * The free API sleeps when nobody uses it, and would miss the reminders of 9
 * o'clock. When it wakes up, it sends the ones it missed.
 */
export async function GET() {
  await connection();
  const { API_URL } = process.env;
  if (!API_URL) return new Response(null, { status: 404 });
  try {
    const { ok } = await fetch(new URL('/api', API_URL), {
      cache: 'no-store',
      signal: AbortSignal.timeout(120_000),
    });
    return new Response(null, { status: ok ? 204 : 502 });
  } catch {
    return new Response(null, { status: 502 });
  }
}
