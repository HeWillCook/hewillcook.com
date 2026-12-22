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
      'The Swift menu bar app, keyboard shortcuts and scripts that run my Mac, with nine workspaces drawn as floor plans.',
  },
  prentis: {
    title: 'Prentis',
    description:
      'A Mac study app built with Tauri, Rust and React. An AI teacher writes interactive lessons that sit next to a searchable bank of formulas and practice exams.',
  },
  pixle: {
    title: 'Pixle',
    description:
      'A daily pixel-art game. Everyone gets the same prompt and five minutes, and Claude Haiku scores each painting without seeing who made it.',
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
      'A five-person Android app for reporting and fixing campus problems, built with Java and Firestore for CS 2340.',
  },
  'ruf-house': {
    title: 'RUF.house',
    description:
      'A live check-in app for a study space near campus, used by more than 20 students. Built with Next.js, TypeScript and Supabase.',
  },
};
