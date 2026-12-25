/** Today's date in India as YYYY-MM-DD, whatever timezone the server uses. */
export function todayInIndia(now = new Date()): string {
  // The en-CA locale formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
    now,
  );
}

/** Date columns have no time. Prisma reads and writes them as midnight UTC. */
export function toDbDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

export function toIsoDate(dbDate: Date): string {
  return dbDate.toISOString().slice(0, 10);
}

export function addDays(dbDate: Date, days: number): Date {
  return new Date(dbDate.getTime() + days * 24 * 60 * 60 * 1000);
}

/** "2027-01-05" to "05 Jan 2027", as the web app shows dates. */
export function formatDate(isoDate: string): string {
  const [year, , day] = isoDate.split('-');
  const month = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'UTC',
  }).format(toDbDate(isoDate));
  return `${day} ${month} ${year}`;
}
