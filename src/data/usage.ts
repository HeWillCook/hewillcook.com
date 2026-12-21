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
      'A local-first desktop learning workspace where you plan a study path with an AI teacher and work inside interactive visual workbenches.',
    href: '/projects/#prentis',
  },
  cookos: {
    name: 'CookOS',
    blurb:
      'My personal computing setup: native macOS utilities, one theme across terminal and editor, and a CLI that reproduces it.',
    href: '/projects/#cookos',
  },
  pixle: {
    name: 'Pixle',
    blurb: 'A daily pixel-art challenge judged blind by Claude Haiku, with galleries and a live co-op canvas.',
    href: '/projects/#pixle',
  },
  spread: {
    name: 'Spread',
    blurb:
      'A phone-first event planner. Guests RSVP from one link, and the menu, shopping list and cost split scale with the headcount.',
    href: '/projects/#spread',
  },
  apply: {
    name: 'apply',
    blurb:
      'An unattended daily pipeline that sweeps job boards, with prompt-injection guardrails and a validator that reverts failed runs.',
    href: '/projects/#agent-tooling',
  },
  'usage-dash': {
    name: 'usage-dash',
    blurb: 'A local dashboard for my AI tool usage and limits. It also publishes the numbers on this page.',
    href: '/projects/#agent-tooling',
  },
  stackcraft: {
    name: 'Stackcraft',
    blurb: 'A browser-local x86 memory-safety game with a live stack inspector.',
    href: '/projects/#security',
  },
  hewillcook: {
    name: 'hewillcook.com',
    blurb: 'This site: static Astro, written in Obsidian and published with one command.',
    href: '/writing/welcome-to-the-kitchen/',
  },
};
