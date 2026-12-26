import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const VIDEO_EXT_RE = /\.(mp4|webm)$/i;
const MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

function walkFiles(dir, predicate, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, predicate, out);
    } else if (entry.isFile() && predicate(full, entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Finds the enclosing folder-per-post slug (directory containing `index.md`)
 * for a file inside `writing/posts/`. Returns null for top-level files.
 */
function enclosingPostSlug(filePath, postsRoot) {
  let current = dirname(filePath);
  while (current !== postsRoot && current.startsWith(postsRoot + '/')) {
    if (existsSync(join(current, 'index.md'))) {
      return relative(postsRoot, current).replace(/\\/g, '/');
    }
    current = dirname(current);
  }
  return null;
}

/**
 * Serves colocated `.mp4`/`.webm` post videos during `astro dev` (with HTTP
 * Range support for Safari) and copies published post videos into `dist/blog/`
 * during `astro build` (never copying videos from `draft: true` posts).
 */
export default function blogVideosIntegration() {
  const postsRoot = resolve('writing/posts');

  return {
    name: 'hewillcook-blog-videos',
    hooks: {
      'astro:server:setup': ({ server }) => {
        server.middlewares.use((req, res, next) => {
          const urlPath = (req.url ?? '').split('?')[0];
          if (!urlPath.startsWith('/blog/') || !VIDEO_EXT_RE.test(urlPath)) {
            return next();
          }

          let decoded;
          try {
            decoded = decodeURIComponent(urlPath.slice('/blog/'.length));
          } catch {
            return next();
          }

          const fullPath = resolve(postsRoot, decoded);
          if (!fullPath.startsWith(postsRoot + '/') || !existsSync(fullPath)) {
            return next();
          }

          const stats = statSync(fullPath);
          if (!stats.isFile()) return next();

          const size = stats.size;
          const contentType = MIME_TYPES[extname(fullPath).toLowerCase()] ?? 'application/octet-stream';
          const rangeHeader = req.headers.range;

          res.setHeader('Content-Type', contentType);
          res.setHeader('Accept-Ranges', 'bytes');

          if (rangeHeader) {
            const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
            if (match && (match[1] || match[2])) {
              const from = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
              const to = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
              if (from > to || from >= size) {
                res.statusCode = 416;
                res.setHeader('Content-Range', `bytes */${size}`);
                res.end();
                return;
              }
              res.statusCode = 206;
              res.setHeader('Content-Range', `bytes ${from}-${to}/${size}`);
              res.setHeader('Content-Length', String(to - from + 1));
              if (req.method === 'HEAD') {
                res.end();
                return;
              }
              createReadStream(fullPath, { start: from, end: to }).pipe(res);
              return;
            }
          }

          res.statusCode = 200;
          res.setHeader('Content-Length', String(size));
          if (req.method === 'HEAD') {
            res.end();
            return;
          }
          createReadStream(fullPath).pipe(res);
        });
      },

      'astro:build:done': ({ dir }) => {
        const distDir = fileURLToPath(dir);
        const videos = walkFiles(postsRoot, (_full, name) => VIDEO_EXT_RE.test(name));
        if (videos.length === 0) return;

        for (const src of videos) {
          const rel = relative(postsRoot, src).replace(/\\/g, '/');
          const slug = enclosingPostSlug(src, postsRoot);

          // Skip videos belonging to unpublished/draft posts (no built HTML in dist/blog/<slug>/).
          if (slug && !existsSync(join(distDir, 'blog', slug, 'index.html'))) {
            continue;
          }

          const dest = join(distDir, 'blog', rel);
          mkdirSync(dirname(dest), { recursive: true });
          copyFileSync(src, dest);
        }
      },
    },
  };
}
