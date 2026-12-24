/** Today's date in India as YYYY-MM-DD, whatever timezone the server uses. */
export function todayInIndia(now = new Date()): string {
  // The en-CA locale formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    now,
  );
}
