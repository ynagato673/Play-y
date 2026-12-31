import type { CustomVoiceCommand, OpticalSettings, StoredPlayerState } from '../types';

const STORAGE_KEY = 'aether_glass_player_state_v1';

export const DEFAULT_OPTICAL_SETTINGS: OpticalSettings = {
  refractionStrength: 1.25,
  bevelDepth: 46,
  chromaticDispersion: 0.72,
  rippleAmplitude: 0.38,
  cornerRadius: 28,
  edgeMagnification: 0.14,
  showCalibrationGrid: false,
  showLoupe: true,
  enablePerimeterFrame: true,
};

export const DEFAULT_VOICE_COMMANDS: CustomVoiceCommand[] = [
  { id: 'cmd-es-play', phrase: 'reproducir', lang: 'es', action: 'play' },
  { id: 'cmd-en-play', phrase: 'play', lang: 'en', action: 'play' },
  { id: 'cmd-es-pause', phrase: 'pausa', lang: 'es', action: 'pause' },
  { id: 'cmd-en-pause', phrase: 'pause', lang: 'en', action: 'pause' },
  { id: 'cmd-es-fwd', phrase: 'adelantar', lang: 'es', action: 'seek-forward' },
  { id: 'cmd-en-fwd', phrase: 'forward', lang: 'en', action: 'seek-forward' },
  { id: 'cmd-es-back', phrase: 'retroceder', lang: 'es', action: 'seek-back' },
  { id: 'cmd-en-back', phrase: 'rewind', lang: 'en', action: 'seek-back' },
  { id: 'cmd-es-mute', phrase: 'silencio', lang: 'es', action: 'mute' },
  { id: 'cmd-en-mute', phrase: 'mute', lang: 'en', action: 'mute' },
  { id: 'cmd-es-unmute', phrase: 'activar sonido', lang: 'es', action: 'unmute' },
  { id: 'cmd-en-unmute', phrase: 'unmute', lang: 'en', action: 'unmute' },
  { id: 'cmd-es-next', phrase: 'siguiente', lang: 'es', action: 'next-media' },
  { id: 'cmd-en-next', phrase: 'next', lang: 'en', action: 'next-media' },
  { id: 'cmd-es-prev', phrase: 'anterior', lang: 'es', action: 'prev-media' },
  { id: 'cmd-en-prev', phrase: 'previous', lang: 'en', action: 'prev-media' },
  { id: 'cmd-es-ar', phrase: 'realidad aumentada', lang: 'es', action: 'toggle-ar' },
  { id: 'cmd-en-ar', phrase: 'spatial mode', lang: 'en', action: 'toggle-ar' },
  { id: 'cmd-es-sub', phrase: 'subtítulos', lang: 'es', action: 'toggle-subtitles' },
  { id: 'cmd-en-sub', phrase: 'subtitles', lang: 'en', action: 'toggle-subtitles' },
  { id: 'cmd-es-grid', phrase: 'cuadrícula', lang: 'es', action: 'toggle-grid' },
  { id: 'cmd-en-grid', phrase: 'grid', lang: 'en', action: 'toggle-grid' },
  { id: 'cmd-es-loupe', phrase: 'lente', lang: 'es', action: 'toggle-loupe' },
  { id: 'cmd-en-loupe', phrase: 'lens', lang: 'en', action: 'toggle-loupe' },
  { id: 'cmd-es-ref-up', phrase: 'más refracción', lang: 'es', action: 'refraction-up' },
  { id: 'cmd-en-ref-up', phrase: 'more refraction', lang: 'en', action: 'refraction-up' },
  { id: 'cmd-es-ref-dn', phrase: 'menos refracción', lang: 'es', action: 'refraction-down' },
  { id: 'cmd-en-ref-dn', phrase: 'less refraction', lang: 'en', action: 'refraction-down' },
];

export const DEFAULT_STORED_STATE: StoredPlayerState = {
  activeMediaId: 'orbital-horizon-8k',
  positions: {},
  bookmarks: [],
  customStreams: [],
  subtitleOverrides: {},
  opticalSettings: DEFAULT_OPTICAL_SETTINGS,
  soundEnabled: true,
  subtitlesEnabled: true,
  bilingualSubtitles: true,
  targetLang: 'en',
  voiceCommands: DEFAULT_VOICE_COMMANDS,
};

export function loadStoredState(): StoredPlayerState {
  if (typeof window === 'undefined') return DEFAULT_STORED_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STORED_STATE;
    const parsed = JSON.parse(raw) as Partial<StoredPlayerState>;
    return {
      ...DEFAULT_STORED_STATE,
      ...parsed,
      opticalSettings: {
        ...DEFAULT_OPTICAL_SETTINGS,
        ...(parsed.opticalSettings || {}),
      },
      positions: parsed.positions || {},
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      customStreams: Array.isArray(parsed.customStreams) ? parsed.customStreams : [],
      subtitleOverrides: parsed.subtitleOverrides || {},
      voiceCommands:
        Array.isArray(parsed.voiceCommands) && parsed.voiceCommands.length > 0
          ? parsed.voiceCommands
          : DEFAULT_VOICE_COMMANDS,
    };
  } catch {
    return DEFAULT_STORED_STATE;
  }
}

export function saveStoredState(state: StoredPlayerState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
