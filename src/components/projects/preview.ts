import { getImage } from 'astro:assets';
import cookos from '../../assets/projects/cookos-control-center.png';
import prentis from '../../assets/projects/prentis-live.png';
import pixle from '../../assets/projects/pixle-porch.png';
import spread from '../../assets/projects/spread-cookout.png';
import stackcraft from '../../assets/projects/stackcraft-live.png';

// Projects without a good screenshot share the site's default preview image.
const SHOTS: Record<string, ImageMetadata> = { cookos, prentis, pixle, spread, stackcraft };
export const previewOf = async (project: string) =>
  SHOTS[project] && (await getImage({ src: SHOTS[project], width: 1200, height: 630, fit: 'cover', position: 'top', format: 'jpg' })).src;
