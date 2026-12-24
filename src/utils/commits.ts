// A year of my GitHub activity: counts for each day and nothing else, so private work
// never shows up by name.
const PAGE = 'https://github.com/users/HeWillCook/contributions';

export interface Commits { total: number; from: string; days: number[] }

export function readCalendar(html: string): Commits | null {
  const days = new Map<string, number>();
  const byId = new Map<string, string>();
  for (const [cell] of html.matchAll(/<td[^>]*data-date="[^"]*"[^>]*>/g)) {
    const date = cell.match(/data-date="([^"]*)"/)![1], id = cell.match(/ id="([^"]*)"/)?.[1];
    if (id) byId.set(id, date);
  }
  for (const [, id, text] of html.matchAll(/<tool-tip[^>]*for="([^"]*)"[^>]*>([^<]*)/g)) {
    const date = byId.get(id);
    if (date) days.set(date, parseInt(text.replace(/,/g, ''), 10) || 0);
  }
  const dates = [...days.keys()].sort();
  if (dates.length < 300) return null;
  const counts = dates.map((d) => days.get(d)!);
  return { total: counts.reduce((a, b) => a + b, 0), from: dates[0], days: counts };
}

async function load(): Promise<Commits | null> {
  try {
    const page = await fetch(PAGE, { signal: AbortSignal.timeout(6000) });
    return page.ok ? readCalendar(await page.text()) : null;
  } catch { return null; }
}
let once: Promise<Commits | null> | undefined;
export const getCommits = () => (once ??= load());
