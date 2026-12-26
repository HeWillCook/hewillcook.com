// One page per project at /projects/<id>/. The ids match the panes in FloorPlanApp.
export const PROJECT_PAGES: Record<string, { title: string; description: string }> = {
  xv6: {
    title: 'xv6 kernel',
    description:
      'A semester inside a small Unix kernel. I added threads, copy-on-write fork, a scheduler and a network card driver, all in C.',
  },
  cookos: {
    title: 'CookOS',
    description:
      'A MacBook, a home server and a gaming PC that work as one. Coding agents build on the server overnight, and the PC takes the GPU jobs.',
  },
  prentis: {
    title: 'Prentis',
    description:
      'A Mac study app. An AI teacher writes interactive lessons, and its hints stop short of the answer.',
  },
  pixle: {
    title: 'Pixle',
    description:
      'A daily pixel-art game. You have five minutes to paint the prompt, and Claude Haiku has to guess what it is.',
  },
  spread: {
    title: 'Spread',
    description:
      'A cookout planner. Guests reply from one link, and Spread works out the headcount, the shopping and who owes what.',
  },
  stackcraft: {
    title: 'Stackcraft',
    description:
      'A browser game in twelve missions. Overflow a buffer, take over the return address, then fix the C that let you in.',
  },
  'agent-tooling': {
    title: 'Agent Tooling',
    description:
      'Two tools I use every day. One ranks new internships each morning, the other counts what my coding agents use.',
  },
  campusfix: {
    title: 'CampusFix',
    description:
      'An Android app for getting broken things on campus fixed. A class project by a team of five.',
  },
  'ruf-house': {
    title: 'RUF.house',
    description:
      'Shows who is at the RUF House, our study spot on campus, right now. More than 20 students have used it.',
  },
};
