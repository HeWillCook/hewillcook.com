# Comments and commits

A small Worker at `api.hewillcook.com`. It keeps the site's comments and serves the live commit count.
The site works without it: the commit chart falls back to the count from the last build, and the comment section says comments didn't load.

| Address | What it does |
| --- | --- |
| `/comments` | Lists approved comments. Posting adds one to the waiting list. |
| `/review` | Where I approve, answer or delete comments. Needs the review key. |
| `/commits` | GitHub's public contribution counts, refreshed every three hours. No repo names. |

## Set it up once

From this folder:

```sh
npm install
(umask 077; printf 'REVIEW_KEY=%s\n' "$(openssl rand -hex 24)" > .env.production)
npx cf deploy --secrets-file .env.production
```

The first deploy creates the database. The table is made on the first request.
Save the key from `.env.production` in a password manager. Git ignores the file.

## After that

- Change something: `npx cf deploy`. The key and the comments stay.
- Read new comments: open <https://api.hewillcook.com/review>. An approved comment can take 30 seconds to appear.
- Work on it here: put `REVIEW_KEY=local-only` in `.dev.vars`, run `npx cf dev --port 4410`, and start the site with `PUBLIC_API=http://localhost:4410 npm run dev`.
- Test it: `npm test`.
