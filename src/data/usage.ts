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
      'A Mac study app where an AI teacher writes interactive lessons for my classes.',
    href: '/projects/prentis/',
  },
  cookos: {
    name: 'CookOS',
    blurb:
      'The menu bar app, shortcuts and scripts that run my Mac.',
    href: '/projects/cookos/',
  },
  pixle: {
    name: 'Pixle',
    blurb: 'A daily pixel-art game. Claude Haiku scores the paintings without seeing who made them.',
    href: '/projects/pixle/',
  },
  spread: {
    name: 'Spread',
    blurb:
      'A cookout planner. Guests reply from one link, and the shopping list and cost split follow the headcount.',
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
    blurb: 'Tracks how much I use each AI coding tool. It supplies the numbers on this page.',
    href: '/projects/agent-tooling/',
  },
  stackcraft: {
    name: 'Stackcraft',
    blurb: 'A browser game that teaches how stack overflows work.',
    href: '/projects/stackcraft/',
  },
  hewillcook: {
    name: 'hewillcook.com',
    blurb: 'This site. I write in Obsidian and publish with one command.',
    href: '/blog/welcome-to-the-kitchen/',
  },
};
