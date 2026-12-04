// Free cover photos (Unsplash licence, via picsum.photos), shipped in
// public/covers as WebP: a 400px thumbnail for the picker, 1600px for the cover.
export type CoverPhoto = { id: string; group: 'events' | 'work' | 'places' | 'nature'; author: string };

export const COVER_GROUPS: { value: CoverPhoto['group']; label: string }[] = [
  { value: 'events', label: 'Events' },
  { value: 'work', label: 'Work' },
  { value: 'places', label: 'Places' },
  { value: 'nature', label: 'Nature' },
];

export const COVER_PHOTOS: CoverPhoto[] = [
  { id: 'events-158', group: 'events', author: "Daniel Robert" },
  { id: 'events-117', group: 'events', author: "Daniel Ebersole" },
  { id: 'events-56', group: 'events', author: "Sebastian Muller" },
  { id: 'work-0', group: 'work', author: "Alejandro Escamilla" },
  { id: 'work-6', group: 'work', author: "Alejandro Escamilla" },
  { id: 'work-48', group: 'work', author: "Luke Chesser" },
  { id: 'work-60', group: 'work', author: "Vadim Sherbakov" },
  { id: 'places-43', group: 'places', author: "Oleg Chursin" },
  { id: 'places-49', group: 'places', author: "Margaret Barley" },
  { id: 'places-57', group: 'places', author: "Nicholas Swanson" },
  { id: 'places-122', group: 'places', author: "Vadim Sherbakov" },
  { id: 'places-164', group: 'places', author: "Linh Nguyen" },
  { id: 'nature-10', group: 'nature', author: "Paul Jarvis" },
  { id: 'nature-15', group: 'nature', author: "Paul Jarvis" },
  { id: 'nature-16', group: 'nature', author: "Paul Jarvis" },
  { id: 'nature-29', group: 'nature', author: "Go Wild" },
  { id: 'nature-37', group: 'nature', author: "Austin Neill" },
  { id: 'nature-46', group: 'nature', author: "Jeffrey Kam" },
  { id: 'nature-54', group: 'nature', author: "Nicholas Swanson" },
  { id: 'nature-62', group: 'nature', author: "Daniel Genser" },
  { id: 'nature-74', group: 'nature', author: "Isaak Dury" },
  { id: 'nature-110', group: 'nature', author: "Kenneth Thewissen" },
  { id: 'nature-112', group: 'nature', author: "Zugr" },
  { id: 'nature-116', group: 'nature', author: "Anton Sulsky" },
  { id: 'nature-128', group: 'nature', author: "Matteo Minelli" },
  { id: 'nature-162', group: 'nature', author: "Dillon McIntosh" },
];

export const coverThumb = (p: CoverPhoto) => `/covers/${p.id}.thumb.webp`;
export const coverFull = (p: CoverPhoto) => `/covers/${p.id}.webp`;
