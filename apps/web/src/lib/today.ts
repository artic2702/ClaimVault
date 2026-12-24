/** Today in India as YYYY-MM-DD, the same rule the API uses. */
export function todayInIndia(): string {
  // The en-CA locale formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format();
}
