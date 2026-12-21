import { getCollection, type CollectionEntry } from 'astro:content';

export type WritingEntry = CollectionEntry<'writing'>;

/**
 * Normalizes both `my-essay.md` and folder-per-post `my-essay/index.md`
 * to a clean URL slug (`my-essay`).
 */
export function postSlug(id: string): string {
  return id.replace(/\/index$/i, '').replace(/\.md$/i, '');
}

export async function getPublishedPosts(): Promise<WritingEntry[]> {
  const entries = await getCollection('writing', ({ data }) => !data.draft);
  return entries.sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf()
  );
}

export function readingTime(body: string | undefined): string {
  if (!body) return '1 min read';
  const words = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()!-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 220));
  return `${minutes} min read`;
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
