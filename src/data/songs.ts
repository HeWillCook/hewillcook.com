// Songs I keep coming back to. The number is the song's id in Apple's catalogue, which
// supplies the 30-second preview, the cover and the link to the full song.
export const SONGS = [
  { id: 1605947423, title: 'Kiwi (feat. Juice)', artist: 'Quarters' },
  { id: 1825601902, title: 'Godstained', artist: 'Quadeca' },
  { id: 1751140755, title: 'Virginia Creeper', artist: 'greek' },
  { id: 1635265471, title: 'Picture in my mind', artist: 'PinkPantheress and Sam Gellaitry' },
  { id: 1564477677, title: 'Assumptions', artist: 'Sam Gellaitry' },
  { id: 6814885768, title: 'crystallized', artist: 'brakence' },
  { id: 1517858446, title: 'Photo ID', artist: 'Remi Wolf' },
  { id: 6782981786, title: 'Caught in a Jam', artist: 'Portraits of Tracy' },
  { id: 1530464700, title: 'Velvet Leaves', artist: 'Puma Blue' },
  { id: 1109715168, title: 'Weird Fishes / Arpeggi', artist: 'Radiohead' },
];

export interface Track { trackId: number; previewUrl?: string; artworkUrl100?: string; trackViewUrl?: string }
export const LOOKUP = `https://itunes.apple.com/lookup?id=${SONGS.map((s) => s.id).join(',')}`;
