import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const writing = defineCollection({
  loader: glob({
    pattern: ['**/*.md', '!**/README.md'],
    base: './writing/posts',
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      tag: z.enum(['Systems', 'CookOS', 'Writing', 'Notes']).default('Writing'),
      draft: z.boolean().default(false),
      heroImage: image().optional(),
      heroCaption: z.string().optional(),
    }),
});

export const collections = { writing };
