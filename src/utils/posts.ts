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
  const entries = await getCollection(
    'writing',
    ({ data }) => import.meta.env.DEV || !data.draft
  );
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

/** The first plain paragraph of a post, without Markdown syntax. */
export function openingParagraph(body: string | undefined): string | undefined {
  const paragraph = body
    ?.replace(/```[\s\S]*?```/g, '')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    // Skip headings, quotes, lists, images and rules.
    .find((block) => block && !/^([#>\-+|!]|\* |\d+\. |\*\*\*)/.test(block));
  return paragraph
    ?.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|\*|`)(.+?)\1/g, '$2')
    .replace(/\s+/g, ' ')
    .replace(/(\w)'(\w)/g, '$1’$2');
}
