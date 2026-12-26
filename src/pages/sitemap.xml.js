import { getPublishedPosts, postSlug } from '../utils/posts';
import { PROJECT_PAGES } from '../data/projects';

// The flat pages only: the cube shows the same ones again
export async function GET({ site }) {
  const posts = await getPublishedPosts();
  const paths = ['/', '/projects/', ...Object.keys(PROJECT_PAGES).map((id) => `/projects/${id}/`), '/blog/', ...posts.map((post) => `/blog/${postSlug(post.id)}/`), '/building/'];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((path) => `<url><loc>${new URL(path, site)}</loc></url>`).join('\n')}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml' } });
}
