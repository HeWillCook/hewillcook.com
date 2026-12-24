import { USAGE_URL, type Usage } from '../data/usage';

/** The latest usage numbers when the site is built. Pages refresh them when they load. */
async function load(): Promise<Usage | null> {
  let builtUsage: Usage | null = null;
  try {
    const response = await fetch(USAGE_URL, { signal: AbortSignal.timeout(5000) });
    if (response.ok) builtUsage = await response.json();
  } catch {}
  
  if (!builtUsage && import.meta.env.DEV) {
    try {
      const { execFileSync } = await import('node:child_process');
      builtUsage = JSON.parse(execFileSync('usage-dash', ['export'], { encoding: 'utf8' }));
    } catch {}
  }
  return builtUsage;
}

let once: Promise<Usage | null> | undefined;
export const getBuiltUsage = () => (once ??= load());
