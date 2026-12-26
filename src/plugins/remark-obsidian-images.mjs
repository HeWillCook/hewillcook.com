import path from 'node:path';
import { visit } from 'unist-util-visit';

const WIKI_EMBED_RE = /!\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|avif|svg)$/i;
const VIDEO_EXT_RE = /\.(mp4|webm)$/i;
const DIM_RE = /^(\d+)(?:x(\d+))?$/i;
const SKIP_CONTAINERS = new Set(['code', 'inlineCode', 'html', 'yaml', 'toml']);

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Parses Obsidian's pipe metadata:
 *   `600`            -> width 600, alt ''
 *   `600x400`        -> width 600, height 400, alt ''
 *   `Caption`        -> alt 'Caption'
 *   `Caption|600`    -> alt 'Caption', width 600
 *   `Caption|600x400`-> alt 'Caption', width 600, height 400
 */
function parseEmbedMeta(rawMeta) {
  if (!rawMeta) return { alt: '', width: null, height: null };
  const parts = rawMeta
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return { alt: '', width: null, height: null };

  let width = null;
  let height = null;
  const lastDim = DIM_RE.exec(parts[parts.length - 1]);
  if (lastDim) {
    width = Number(lastDim[1]);
    height = lastDim[2] ? Number(lastDim[2]) : null;
    parts.pop();
  }

  return {
    alt: parts.join(' | '),
    width,
    height,
  };
}

function sizeStyle(width, height) {
  if (!width) return null;
  if (height) {
    return `width: min(100%, ${width}px); max-height: ${height}px; object-fit: contain; margin-inline: auto;`;
  }
  return `width: min(100%, ${width}px); margin-inline: auto;`;
}

function resolveImageUrl(target) {
  if (
    target.startsWith('./') ||
    target.startsWith('../') ||
    target.startsWith('/') ||
    /^https?:\/\//i.test(target)
  ) {
    return target;
  }
  return `./${target}`;
}

function resolveVideoUrl(target, filePath) {
  if (target.startsWith('/') || /^https?:\/\//i.test(target)) {
    return target;
  }
  if (filePath) {
    const normalizedFile = filePath.replace(/\\/g, '/');
    const marker = '/writing/posts/';
    const idx = normalizedFile.lastIndexOf(marker);
    const relFromPosts =
      idx !== -1
        ? normalizedFile.slice(idx + marker.length)
        : normalizedFile.startsWith('writing/posts/')
          ? normalizedFile.slice('writing/posts/'.length)
          : null;
    if (relFromPosts) {
      const postDir = path.posix.dirname(relFromPosts);
      const joined = path.posix.normalize(
        postDir === '.' ? target : path.posix.join(postDir, target)
      );
      if (!joined.startsWith('..')) {
        const encoded = joined
          .split('/')
          .map((seg) => encodeURIComponent(seg))
          .join('/');
        return `/blog/${encoded}`;
      }
    }
  }
  return target.startsWith('./') || target.startsWith('../')
    ? target
    : `./${target}`;
}

function makeImageNode(target, meta) {
  const style = sizeStyle(meta.width, meta.height);
  const node = {
    type: 'image',
    url: resolveImageUrl(target),
    alt: meta.alt,
    title: null,
  };
  if (style) {
    node.data = { hProperties: { style } };
  }
  return node;
}

function makeVideoHtml({ src, caption, width, height, standalone }) {
  const attrs = [
    'controls',
    'playsinline',
    'preload="metadata"',
    `src="${escapeHtml(src)}"`,
  ];
  const style = sizeStyle(width, height);
  if (style) attrs.push(`style="${escapeHtml(style)}"`);
  if (caption && !standalone) {
    attrs.push(`aria-label="${escapeHtml(caption)}"`);
  }
  const videoTag = `<video ${attrs.join(' ')}></video>`;
  if (standalone && caption) {
    return `<figure class="post-video">${videoTag}<figcaption>${escapeHtml(caption)}</figcaption></figure>`;
  }
  return videoTag;
}

/**
 * Transforms Obsidian image and video embeds across all nested Markdown blocks
 * (paragraphs, lists, blockquotes, Obsidian callouts, table cells, etc.):
 * - `![[diagram.png]]`, `![[diagram.png|Caption]]`, `![[diagram.png|600]]`, `![[diagram.png|Caption|600]]`
 * - `![[demo.mp4]]`, `![[demo.mp4|Caption]]`, `![[demo.webm|600]]`, `![Caption](./demo.mp4)`
 */
export default function remarkObsidianImages() {
  return (tree, file) => {
    const filePath = file?.path ?? file?.history?.[0] ?? '';

    visit(tree, (node, index, parent) => {
      if (SKIP_CONTAINERS.has(node.type) || !Array.isArray(node.children)) {
        return;
      }

      let changed = false;
      const nextChildren = [];

      for (const child of node.children) {
        // Also convert standard Markdown video links `![Caption](./demo.mp4)`
        if (child.type === 'image' && typeof child.url === 'string' && VIDEO_EXT_RE.test(child.url)) {
          changed = true;
          nextChildren.push({
            type: 'obsidianVideo',
            src: resolveVideoUrl(child.url.trim(), filePath),
            caption: (child.alt ?? '').trim(),
            width: null,
            height: null,
          });
          continue;
        }

        if (child.type !== 'text' || !child.value.includes('![[')) {
          nextChildren.push(child);
          continue;
        }

        let lastIndex = 0;
        WIKI_EMBED_RE.lastIndex = 0;
        let match;
        while ((match = WIKI_EMBED_RE.exec(child.value)) !== null) {
          const [full, rawTarget, rawMeta] = match;
          const target = rawTarget.trim();
          const isImage = IMAGE_EXT_RE.test(target);
          const isVideo = VIDEO_EXT_RE.test(target);
          if (!isImage && !isVideo) continue;

          changed = true;
          if (match.index > lastIndex) {
            nextChildren.push({
              type: 'text',
              value: child.value.slice(lastIndex, match.index),
            });
          }

          const meta = parseEmbedMeta(rawMeta);
          if (isImage) {
            nextChildren.push(makeImageNode(target, meta));
          } else {
            nextChildren.push({
              type: 'obsidianVideo',
              src: resolveVideoUrl(target, filePath),
              caption: meta.alt,
              width: meta.width,
              height: meta.height,
            });
          }

          lastIndex = match.index + full.length;
        }

        if (lastIndex === 0) {
          nextChildren.push(child);
        } else if (lastIndex < child.value.length) {
          nextChildren.push({
            type: 'text',
            value: child.value.slice(lastIndex),
          });
        }
      }

      if (!changed) return;

      // If a paragraph holds a single captioned video embed, replace the <p>
      // with a standalone <figure class="post-video"> for valid HTML.
      if (node.type === 'paragraph' && parent && typeof index === 'number') {
        const meaningful = nextChildren.filter(
          (c) => !(c.type === 'text' && c.value.trim() === '')
        );
        if (
          meaningful.length === 1 &&
          meaningful[0].type === 'obsidianVideo' &&
          meaningful[0].caption
        ) {
          parent.children[index] = {
            type: 'html',
            value: makeVideoHtml({ ...meaningful[0], standalone: true }),
          };
          return;
        }
      }

      node.children = nextChildren.map((child) =>
        child.type === 'obsidianVideo'
          ? { type: 'html', value: makeVideoHtml({ ...child, standalone: false }) }
          : child
      );
    });
  };
}
