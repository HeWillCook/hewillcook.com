import { visit } from 'unist-util-visit';

const WIKI_IMAGE_RE = /!\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|avif|svg)$/i;

/**
 * Lets Will paste images directly in Obsidian using either standard Markdown
 * `![Caption](./diagram.png)` OR Obsidian wikilinks `![[diagram.png]]` /
 * `![[diagram.png|Caption text]]`, and resolves them cleanly for Astro's
 * built-in image optimizer.
 */
export default function remarkObsidianImages() {
  return (tree) => {
    visit(tree, 'paragraph', (node) => {
      if (!node.children || node.children.length === 0) return;

      const nextChildren = [];
      for (const child of node.children) {
        if (child.type !== 'text' || !child.value.includes('![[')) {
          nextChildren.push(child);
          continue;
        }

        let lastIndex = 0;
        WIKI_IMAGE_RE.lastIndex = 0;
        let match;
        while ((match = WIKI_IMAGE_RE.exec(child.value)) !== null) {
          const [full, rawTarget, rawAlt] = match;
          const target = rawTarget.trim();
          if (!IMAGE_EXT_RE.test(target)) continue;

          if (match.index > lastIndex) {
            nextChildren.push({
              type: 'text',
              value: child.value.slice(lastIndex, match.index),
            });
          }

          const url =
            target.startsWith('./') ||
            target.startsWith('../') ||
            target.startsWith('/') ||
            /^https?:\/\//i.test(target)
              ? target
              : `./${target}`;

          nextChildren.push({
            type: 'image',
            url,
            alt: rawAlt ? rawAlt.trim() : '',
            title: null,
          });

          lastIndex = match.index + full.length;
        }

        if (lastIndex < child.value.length) {
          nextChildren.push({
            type: 'text',
            value: child.value.slice(lastIndex),
          });
        }
      }

      node.children = nextChildren;
    });
  };
}
