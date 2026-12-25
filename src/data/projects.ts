// One page per project at /projects/<id>/. The ids match the panes in FloorPlanApp.
export const PROJECT_PAGES: Record<string, { title: string; description: string }> = {
  xv6: {
    title: 'xv6 kernel',
    description:
      'About 20 system calls, copy-on-write fork, threads, a priority scheduler and an Intel e1000 network driver, written in C for the xv6 teaching kernel.',
  },
  cookos: {
    title: 'CookOS',
    description:
      'What ties my computers together: a light MacBook to work on, a gaming PC that takes the heavy GPU jobs, and one set of shortcuts and commands for both.',
  },
  prentis: {
    title: 'Prentis',
    description:
      'A Mac study app where an AI teacher writes interactive lessons, next to a searchable bank of formulas and practice exams.',
  },
  pixle: {
    title: 'Pixle',
    description:
      'A daily pixel-art game. Everyone gets the same prompt and five minutes, then Claude Haiku guesses what you drew and scores it.',
  },
  spread: {
    title: 'Spread',
    description:
      'A cookout planner that turns replies from one link into a headcount, a shopping list and a cost split.',
  },
  stackcraft: {
    title: 'Stackcraft',
    description:
      'A browser game with twelve missions about memory safety on 32-bit x86. Overflow the buffer, take over the return address, then fix the C code.',
  },
  'agent-tooling': {
    title: 'Agent Tooling',
    description:
      'Two tools I use every day: apply ranks new internships each morning, and usage-dash tracks how much I use each AI coding tool.',
  },
  campusfix: {
    title: 'CampusFix',
    description:
      'An Android app for reporting and fixing campus problems, built by a team of five.',
  },
  'ruf-house': {
    title: 'RUF.house',
    description:
      'A check-in app for our study spot on campus. More than 20 students have used it.',
  },
};
