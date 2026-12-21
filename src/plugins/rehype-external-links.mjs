import { visit } from 'unist-util-visit';

/**
 * Automatically sets target="_blank" and rel="noopener noreferrer" on all
 * external http(s) links and /rss.xml inside Markdown blog posts.
 */
export default function rehypeExternalLinks() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'a' || !node.properties?.href) return;
      const href = String(node.properties.href);
      if (/^https?:\/\//i.test(href) || href === '/rss.xml') {
        node.properties.target = '_blank';
        node.properties.rel = 'noopener noreferrer';
      }
    });
  };
}
