import rss from '@astrojs/rss';
import { getPublishedPosts, postSlug } from '../utils/posts';

export async function GET(context) {
  const posts = await getPublishedPosts();
  return rss({
    title: 'Will Cook · hewillcook.com',
    description: 'Essays and technical notes from The Kitchen.',
    site: context.site,
    items: posts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.pubDate,
      description: post.data.description,
      link: `/writing/${postSlug(post.id)}/`,
      categories: [post.data.tag],
    })),
    customData: '<language>en-us</language>',
  });
}
