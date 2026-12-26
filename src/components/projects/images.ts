// The pictures used on project pages, resized once for both the flat site and the cube.
import { getImage } from 'astro:assets';
import pixleRaw from '../../assets/projects/pixle-porch.png';
import pixlePartyRaw from '../../assets/projects/pixle-party.png';
import pixleScoresRaw from '../../assets/projects/pixle-scores.png';
import pixleGalleryRaw from '../../assets/projects/pixle-gallery.png';
import prentisRaw from '../../assets/projects/prentis-live.png';
import prentisPaperRaw from '../../assets/projects/prentis-paper.png';
import prentisLibraryRaw from '../../assets/projects/prentis-library.png';
import prentisSubjectsRaw from '../../assets/projects/prentis-subjects.png';
import cookosRaw from '../../assets/projects/cookos-control-center.png';
import grillRaw from '../../assets/projects/grill-frames.jpg';
import cookosArchRaw from '../../assets/projects/cookos-architecture.svg';
import spreadRaw from '../../assets/projects/spread-cookout.png';
import spreadGuestRaw from '../../assets/projects/spread-guest.png';
import spreadShoppingRaw from '../../assets/projects/spread-shopping.png';
import spreadSplitRaw from '../../assets/projects/spread-split.png';
import stackcraftRaw from '../../assets/projects/stackcraft-live.png';
import stackcraftCardRaw from '../../assets/projects/stackcraft-card.png';
import stackcraftReturnRaw from '../../assets/projects/stackcraft-return.png';
import stackcraftCanaryRaw from '../../assets/projects/stackcraft-canary.png';
import xv6ArchRaw from '../../assets/projects/xv6-architecture.svg';
import xv6RingRaw from '../../assets/projects/xv6-ring.svg';
import agentArchRaw from '../../assets/projects/agent-tooling-architecture.svg';
import agentArchCode from '../../assets/projects/agent-tooling-architecture.svg?raw';
import campusfixRaw from '../../assets/projects/campusfix-showcase.png';
import rufRaw from '../../assets/projects/ruf-house.png';
import willRaw from '../../assets/will-headshot.jpg';
import keyboardRaw from '../../../writing/posts/welcome-to-the-kitchen/shortcut-keyboard.png';

const web = (src: ImageMetadata, width = 1400) => getImage({ src, width, format: 'webp' });

export const [
  pixleImg,
  pixlePartyImg,
  pixleScoresImg,
  pixleGalleryImg,
  prentisImg,
  prentisPaperImg,
  prentisLibraryImg,
  prentisSubjectsImg,
  cookosImg,
  spreadImg,
  spreadGuestImg,
  spreadShoppingImg,
  spreadSplitImg,
  stackcraftCardImg,
  stackcraftImg,
  stackcraftReturnImg,
  stackcraftCanaryImg,
  campusfixImg,
  rufImg,
  willImg,
  keyboardImg,
  grillStrip,
] = await Promise.all([
  web(pixleRaw),
  web(pixlePartyRaw),
  web(pixleScoresRaw),
  web(pixleGalleryRaw),
  web(prentisRaw),
  web(prentisPaperRaw),
  web(prentisLibraryRaw),
  web(prentisSubjectsRaw),
  web(cookosRaw),
  web(spreadRaw),
  web(spreadGuestRaw, 780),
  web(spreadShoppingRaw),
  web(spreadSplitRaw),
  web(stackcraftCardRaw, 1000),
  web(stackcraftRaw),
  web(stackcraftReturnRaw),
  web(stackcraftCanaryRaw),
  web(campusfixRaw),
  web(rufRaw),
  web(willRaw, 640),
  web(keyboardRaw),
  web(grillRaw, 2560),
]);
export { cookosArchRaw, xv6ArchRaw, xv6RingRaw, agentArchRaw };
/** The corner of the diagram, large enough to read in a list */
export const agentCorner = { src: `data:image/svg+xml,${encodeURIComponent(agentArchCode.replace('viewBox="0 0 960 540" width="960" height="540"', 'viewBox="0 0 960 540" width="960" height="540"'))}` };
