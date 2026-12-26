import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const writing = defineCollection({
  loader: glob({
    pattern: ['**/*.md', '!**/README.md'],
    base: './writing/posts',
  }),
  schema: ({ image }) =>
    z
      .object({
        title: z.string(),
        description: z.string().default(''),
        pubDate: z.coerce.date(),
        updatedDate: z.coerce.date().optional(),
        tag: z.enum(['Systems', 'CookOS', 'Writing', 'Notes']).default('Writing'),
        draft: z.boolean().default(false),
        heroImage: image().optional(),
        heroCaption: z.string().optional(),
      })
      .superRefine((data, ctx) => {
        if (!data.draft && data.description.trim().length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['description'],
            message: 'Published posts (draft: false) must have a non-empty description.',
          });
        }
      }),
});

export const collections = { writing };
