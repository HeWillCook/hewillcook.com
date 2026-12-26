// Published by usage-dash on my laptop, on its own branch, so the page stays
// current without rebuilding the site. Contains totals and model names only.
export const USAGE_URL =
  'https://raw.githubusercontent.com/HeWillCook/hewillcook.com/usage-data/usage.json';

export interface Usage {
  version: 1;
  generatedAt: string;
  since: string | null;
  allTimeTokens: number;
  weeks: string[];
  totals: { tokens: number; cachedShare: number; sessions: number; activeDays: number };
  tools: Record<string, number[]>;
  /** The computers the agents ran on. Missing from older files. */
  machines?: { name: string; tokens: number; weeks: number[] }[];
  models: { name: string; tokens: number }[];
  projects: {
    id: string;
    tokens: number;
    sessions: number;
    lastActive: string;
    models: string[];
    weeks: number[];
  }[];
}

// Only projects listed here are ever shown, and each one is already on /projects/.
export const PROJECTS: Record<string, { name: string; blurb: string; href: string }> = {
  prentis: {
    name: 'Prentis',
    blurb:
      'A Mac study app where an AI teacher writes the lessons.',
    href: '/projects/prentis/',
  },
  cookos: {
    name: 'CookOS',
    blurb:
      'Makes my MacBook, my home server and my gaming PC work as one.',
    href: '/projects/cookos/',
  },
  pixle: {
    name: 'Pixle',
    blurb: 'A daily pixel-art game where Claude Haiku guesses what you drew.',
    href: '/projects/pixle/',
  },
  spread: {
    name: 'Spread',
    blurb:
      'A cookout planner that starts with one link.',
    href: '/projects/spread/',
  },
  apply: {
    name: 'apply',
    blurb:
      'Checks job boards every morning and ranks the internships that fit me.',
    href: '/projects/agent-tooling/',
  },
  'usage-dash': {
    name: 'usage-dash',
    blurb: 'Counts what my coding agents use. The numbers on this page come from it.',
    href: '/projects/agent-tooling/',
  },
  stackcraft: {
    name: 'Stackcraft',
    blurb: 'A browser game about breaking into C programs, and fixing them.',
    href: '/projects/stackcraft/',
  },
  hewillcook: {
    name: 'hewillcook.com',
    blurb: 'This site. I write in Obsidian and publish with one command.',
    href: '/blog/welcome-to-the-kitchen/',
  },
};
