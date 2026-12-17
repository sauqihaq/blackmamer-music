import type { EqPreset, Playlist, Track } from '../types/music';

export const APP_VERSION = '1.0.0';
export const EQ_FREQUENCIES = [60, 230, 1000, 4000, 14000] as const;
export const EQ_LABELS = ['60Hz', '230Hz', '1kHz', '4kHz', '14kHz'] as const;

export const EQ_PRESETS: EqPreset[] = [
  { name: 'Flat', gains: [0, 0, 0, 0, 0] },
  { name: 'Bass', gains: [6.5, 4.0, -0.5, 1.0, 2.0] },
  { name: 'Studio', gains: [1.5, 3.8, -1.8, 2.8, 4.2] },
  { name: 'Vocal', gains: [-2.0, 0.8, 4.6, 3.5, 1.0] },
];

export const GENRES = [
  { name: 'Ambient', count: '14 tracks' },
  { name: 'Electronic', count: '22 tracks' },
  { name: 'Minimal', count: '11 tracks' },
  { name: 'Lo-Fi', count: '19 tracks' },
  { name: 'Instrumental', count: '16 tracks' },
  { name: 'Focus', count: '12 tracks' },
  { name: 'Synthwave', count: '15 tracks' },
  { name: 'Night', count: '18 tracks' },
] as const;

/**
 * 10 pre-configured studio-grade tracks with rich real-time Web Audio synth
 * recipes (so playback works 100% offline with zero broken links, full live FFT
 * visualizer, real 5-band EQ, and dual-deck crossfade) plus time-synced lyrics.
 * Users can also add unlimited SoundCloud tracks/playlists, import local files,
 * or push new direct-stream/SoundCloud tracks via remote catalog.json.
 */
export const DEFAULT_TRACKS: Track[] = [
  {
    id: 'bm-01',
    title: 'Still Horizon',
    artist: 'Kaelen Voss',
    album: 'Single',
    genre: 'Ambient',
    duration: 236,
    cover: '/covers/cover-horizon.webp',
    source: 'synth',
    featured: true,
    plays: '2.4M',
    synth: {
      bpm: 84,
      chords: [
        [45, 52, 57, 60, 64, 67], // Am9
        [41, 48, 53, 57, 60, 64], // Fmaj9
        [48, 55, 60, 64, 67, 71], // Cmaj7
        [43, 50, 55, 59, 62, 67], // G6
      ],
      arp: [64, 67, 72, 71, 67, 64, 69, 67],
      drums: 'minimal',
      cutoff: 1650,
      padGain: 0.34,
      keysGain: 0.28,
      bassGain: 0.38,
      arpGain: 0.16,
      reverbMix: 0.48,
    },
    lyrics: [
      { time: 0, text: 'Shadows fall quietly along the floor' },
      { time: 10, text: 'Every soft note fades into the grey' },
      { time: 20, text: 'Silence settles over silver light' },
      { time: 32, text: 'Drifting slowly past the midnight glass' },
      { time: 44, text: 'Nothing stays except the quiet sound' },
      { time: 58, text: 'Spinning grooves reflecting distant air' },
      { time: 72, text: 'Reflections bending through the open dark' },
      { time: 86, text: 'Hold the stillness till the morning comes' },
      { time: 102, text: 'Waves dissolve beneath a chrome horizon' },
      { time: 118, text: 'Every heartbeat answers in slow time' },
      { time: 136, text: 'Silence settles over silver light' },
      { time: 156, text: 'Floating weightless where the night begins' },
      { time: 180, text: 'Fade out gently on the final ring' },
    ],
  },
  {
    id: 'bm-02',
    title: 'Silver Mist',
    artist: 'Mira Lin',
    album: 'Glasswater',
    genre: 'Lo-Fi',
    duration: 212,
    cover: '/covers/cover-mist.webp',
    source: 'synth',
    plays: '1.8M',
    synth: {
      bpm: 78,
      chords: [
        [50, 57, 60, 64, 69], // Dm9
        [43, 50, 53, 57, 64], // G13
        [48, 55, 59, 62, 67], // Cmaj9
        [45, 52, 55, 60, 64], // Am7
      ],
      arp: [69, 67, 64, 62, 64, 67, 72, 69],
      drums: 'lofi',
      cutoff: 1350,
      padGain: 0.26,
      keysGain: 0.34,
      bassGain: 0.36,
      arpGain: 0.12,
      reverbMix: 0.42,
    },
    lyrics: [
      { time: 0, text: 'Rain taps soft against the windowpane' },
      { time: 12, text: 'Steam rises slow from the porcelain cup' },
      { time: 24, text: 'Silver mist covers the empty street' },
      { time: 38, text: 'Vinyl crackles in the quiet room' },
      { time: 52, text: 'No need to rush the passing of the hour' },
      { time: 68, text: 'Warm dust dancing in a pale white beam' },
      { time: 86, text: 'Let the melody carry the afternoon' },
      { time: 108, text: 'Soft chords turning into drifting fog' },
      { time: 134, text: 'Silver mist fades with the setting sun' },
    ],
  },
  {
    id: 'bm-03',
    title: 'Quiet Room',
    artist: 'Soren Hale',
    album: 'Brutalist Studies',
    genre: 'Minimal',
    duration: 198,
    cover: '/covers/cover-arch.webp',
    source: 'synth',
    plays: '1.1M',
    synth: {
      bpm: 92,
      chords: [
        [40, 47, 52, 55, 59], // Em7
        [48, 55, 59, 64, 67], // Cmaj7
        [43, 50, 54, 59, 62], // Gmaj7
        [47, 54, 57, 62, 66], // Bm7
      ],
      arp: [67, 66, 62, 59, 64, 66, 67, 71],
      drums: 'minimal',
      cutoff: 1800,
      padGain: 0.28,
      keysGain: 0.25,
      bassGain: 0.34,
      arpGain: 0.19,
      reverbMix: 0.52,
    },
    lyrics: [
      { time: 0, text: 'Concrete arches cast a steady line' },
      { time: 14, text: 'Sun moves slowly down the pale grey wall' },
      { time: 28, text: 'Inside a quiet room we hear it all' },
      { time: 44, text: 'Footsteps echo then return to peace' },
      { time: 62, text: 'Minimal tones stacked inside the space' },
      { time: 82, text: 'Breathe in the silence between each chord' },
      { time: 106, text: 'Light folds gently as the shadows grow' },
    ],
  },
  {
    id: 'bm-04',
    title: 'Nocturne 04',
    artist: 'Blackmamer Studio',
    album: 'Chrome Tape',
    genre: 'Electronic',
    duration: 244,
    cover: '/covers/cover-waves.webp',
    source: 'synth',
    plays: '3.1M',
    synth: {
      bpm: 110,
      chords: [
        [48, 55, 58, 62, 63], // Cm9
        [44, 51, 55, 58, 60], // Abmaj9
        [46, 53, 56, 60, 62], // Bb6
        [43, 50, 53, 58, 62], // Gm7
      ],
      arp: [63, 67, 70, 74, 70, 67, 65, 63],
      drums: 'pulse',
      cutoff: 2400,
      padGain: 0.30,
      keysGain: 0.22,
      bassGain: 0.44,
      arpGain: 0.22,
      reverbMix: 0.36,
    },
    lyrics: [
      { time: 0, text: 'City headlights blur into a ring' },
      { time: 11, text: 'Low bass hums beneath the steel overpass' },
      { time: 23, text: 'Midnight frequency locked on the dial' },
      { time: 36, text: 'Liquid silver cutting through the night' },
      { time: 50, text: 'Keep the engine running till we fade' },
      { time: 66, text: 'Blackmamer signal rising in the dark' },
      { time: 84, text: 'Every pulse aligned in glowing waves' },
      { time: 104, text: 'Speeding past the static on the road' },
    ],
  },
  {
    id: 'bm-05',
    title: 'Monolith',
    artist: 'Kaelen Voss',
    album: 'Obsidian',
    genre: 'Night',
    duration: 228,
    cover: '/covers/cover-monolith.webp',
    source: 'synth',
    plays: '1.5M',
    synth: {
      bpm: 102,
      chords: [
        [42, 49, 52, 56, 57], // F#m9
        [38, 45, 49, 52, 54], // Dmaj9
        [40, 47, 51, 56, 59], // Emaj7
        [37, 44, 47, 52, 56], // C#m7
      ],
      arp: [61, 64, 66, 68, 66, 64, 61, 59],
      drums: 'deep',
      cutoff: 1500,
      padGain: 0.36,
      keysGain: 0.20,
      bassGain: 0.46,
      arpGain: 0.14,
      reverbMix: 0.45,
    },
    lyrics: [
      { time: 0, text: 'Standing tall inside a beam of white' },
      { time: 16, text: 'Dark stone gleaming under quiet clouds' },
      { time: 34, text: 'Gravity pulls every note below' },
      { time: 54, text: 'Deep resonance shaking through the mist' },
      { time: 76, text: 'Monolith of silence in the void' },
      { time: 100, text: 'Wait until the final echo clears' },
    ],
  },
  {
    id: 'bm-06',
    title: 'Afterglow',
    artist: 'Mira Lin',
    album: 'Solaris',
    genre: 'Synthwave',
    duration: 218,
    cover: '/covers/cover-eclipse.webp',
    source: 'synth',
    plays: '2.0M',
    synth: {
      bpm: 116,
      chords: [
        [45, 52, 57, 60, 64], // Am
        [48, 55, 60, 64, 67], // C
        [41, 48, 53, 57, 60], // F
        [43, 50, 55, 59, 62], // G
      ],
      arp: [69, 72, 76, 79, 76, 72, 71, 67],
      drums: 'pulse',
      cutoff: 2650,
      padGain: 0.32,
      keysGain: 0.24,
      bassGain: 0.42,
      arpGain: 0.24,
      reverbMix: 0.38,
    },
    lyrics: [
      { time: 0, text: 'Halo glowing round the darkened moon' },
      { time: 12, text: 'Warm horizon burning orange and blue' },
      { time: 25, text: 'Caught inside the endless afterglow' },
      { time: 40, text: 'Chasing light across the open sky' },
      { time: 56, text: 'Analog synth drifting in the breeze' },
      { time: 74, text: 'Never let the night fade too fast' },
    ],
  },
  {
    id: 'bm-07',
    title: 'Pale Echo',
    artist: 'Soren Hale',
    album: 'Rings',
    genre: 'Focus',
    duration: 204,
    cover: '/covers/cover-torus.webp',
    source: 'synth',
    plays: '940K',
    synth: {
      bpm: 74,
      chords: [
        [48, 55, 60, 62, 67], // Csus2
        [45, 52, 57, 59, 64], // Asus2
        [41, 48, 53, 55, 60], // Fsus2
        [43, 50, 55, 57, 62], // Gsus2
      ],
      arp: [72, 74, 79, 76, 74, 72, 67, 72],
      drums: 'none',
      cutoff: 1250,
      padGain: 0.38,
      keysGain: 0.30,
      bassGain: 0.28,
      arpGain: 0.14,
      reverbMix: 0.62,
    },
    lyrics: [
      { time: 0, text: 'Instrumental — Deep Focus Session' },
      { time: 20, text: 'Clear the noise and follow the pulse' },
      { time: 50, text: 'Steady focus in a tranquil frame' },
      { time: 90, text: 'Circles turning without hurry' },
    ],
  },
  {
    id: 'bm-08',
    title: 'Drift',
    artist: 'Aris',
    album: 'Zero Phase',
    genre: 'Instrumental',
    duration: 221,
    cover: '/covers/cover-vinyl.webp',
    source: 'synth',
    plays: '1.3M',
    synth: {
      bpm: 88,
      chords: [
        [47, 54, 57, 61, 62], // Bm9
        [43, 50, 54, 57, 59], // Gmaj9
        [50, 57, 61, 64, 66], // Dmaj9
        [45, 52, 56, 59, 61], // Aadd9
      ],
      arp: [66, 69, 73, 74, 73, 69, 66, 62],
      drums: 'lofi',
      cutoff: 1700,
      padGain: 0.28,
      keysGain: 0.32,
      bassGain: 0.35,
      arpGain: 0.16,
      reverbMix: 0.44,
    },
    lyrics: [
      { time: 0, text: 'Needle drops softly on brushed chrome' },
      { time: 18, text: 'Gentle drift across thirty-three rpm' },
      { time: 42, text: 'Every groove remembers yesterday' },
      { time: 74, text: 'Keep spinning slow until sunrise' },
    ],
  },
  {
    id: 'bm-09',
    title: 'Velvet Pulse',
    artist: 'Blackmamer Studio',
    album: 'Chrome Tape',
    genre: 'Electronic',
    duration: 249,
    cover: '/covers/cover-obsidian.webp',
    source: 'synth',
    plays: '2.7M',
    synth: {
      bpm: 118,
      chords: [
        [45, 52, 55, 59, 60], // Am9
        [43, 50, 53, 57, 60], // Gm9/G
        [41, 48, 52, 55, 57], // Fmaj9
        [40, 47, 50, 55, 59], // Em7
      ],
      arp: [64, 67, 71, 76, 71, 67, 64, 60],
      drums: 'deep',
      cutoff: 2200,
      padGain: 0.30,
      keysGain: 0.20,
      bassGain: 0.48,
      arpGain: 0.22,
      reverbMix: 0.34,
    },
    lyrics: [
      { time: 0, text: 'Velvet kick beneath the neon haze' },
      { time: 14, text: 'Sub-bass glowing like a polished ring' },
      { time: 30, text: 'Hands up moving in the midnight floor' },
      { time: 48, text: 'Chrome reflection flashing on the glass' },
      { time: 68, text: 'Blackmamer Studio on the decks tonight' },
    ],
  },
  {
    id: 'bm-10',
    title: 'Midnight Static',
    artist: 'Aris & Mira Lin',
    album: 'Late Transmissions',
    genre: 'Night',
    duration: 194,
    cover: '/covers/cover-horizon.webp',
    source: 'synth',
    plays: '860K',
    synth: {
      bpm: 80,
      chords: [
        [52, 59, 62, 66, 67], // Em9
        [48, 55, 59, 62, 64], // Cmaj9
        [45, 52, 55, 59, 60], // Am9
        [47, 54, 57, 60, 63], // B7b9
      ],
      arp: [71, 67, 66, 62, 64, 67, 71, 74],
      drums: 'lofi',
      cutoff: 1400,
      padGain: 0.32,
      keysGain: 0.30,
      bassGain: 0.34,
      arpGain: 0.15,
      reverbMix: 0.50,
    },
    lyrics: [
      { time: 0, text: 'Tuning through the midnight static line' },
      { time: 16, text: 'Faint voices calling from across the bay' },
      { time: 36, text: 'Two quiet signals meeting in the haze' },
      { time: 60, text: 'Stay on the channel till the night goes still' },
    ],
  },
];

export const DEFAULT_PLAYLISTS: Playlist[] = [
  {
    id: 'pl-late-night',
    name: 'Late Night',
    description: 'Deep monochrome rhythms for after hours.',
    cover: '/covers/cover-eclipse.webp',
    trackIds: ['bm-01', 'bm-04', 'bm-05', 'bm-09', 'bm-10'],
    builtIn: true,
  },
  {
    id: 'pl-deep-focus',
    name: 'Deep Focus',
    description: 'Calm ambient & lo-fi textures to stay in flow.',
    cover: '/covers/cover-mist.webp',
    trackIds: ['bm-07', 'bm-02', 'bm-03', 'bm-08'],
    builtIn: true,
  },
  {
    id: 'pl-minimal-mono',
    name: 'Minimal Mono',
    description: 'Clean, restrained Blackmamer Studio essentials.',
    cover: '/covers/cover-vinyl.webp',
    trackIds: ['bm-03', 'bm-01', 'bm-08', 'bm-06', 'bm-04'],
    builtIn: true,
  },
];

/**
 * Curated official public SoundCloud showcase links.
 * Clicking "Import & Play" resolves real title, artist, and artwork via
 * SoundCloud's official public oEmbed / HTML5 Widget API (no API key needed).
 */
export const SOUNDCLOUD_CURATED_STARTERS = [
  {
    label: 'Lofi Girl — Beats to Relax/Study',
    genre: 'Lo-Fi',
    url: 'https://soundcloud.com/lofi_girl/sets/lofi-hip-hop-music-beats-to-relax-study-to',
  },
  {
    label: 'NCS — Electronic Releases',
    genre: 'Electronic',
    url: 'https://soundcloud.com/nocopyrightsounds',
  },
  {
    label: 'Soulection — Radio & Underground',
    genre: 'Night',
    url: 'https://soundcloud.com/soulection',
  },
  {
    label: 'Chillhop Music — Essentials',
    genre: 'Focus',
    url: 'https://soundcloud.com/chillhopdotcom',
  },
];
