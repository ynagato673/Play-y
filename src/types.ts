export interface SubtitleCue {
  id: string;
  start: number;
  end: number;
  original: string;
  translation: string;
}

export type MediaSourceKind = 'showcase' | 'local-file' | 'stream-url';

export interface MediaItem {
  id: string;
  title: string;
  director: string;
  category: string;
  year: string;
  resolutionLabel: string;
  codecLabel: string;
  fps: number;
  audioLabel: string;
  duration: number;
  description: string;
  sourceKind: MediaSourceKind;
  posterUrl: string;
  videoUrl?: string;
  accentHex: string;
  motionPreset: 'orbit-pan' | 'atrium-rise' | 'ridge-sweep' | 'caustic-drift' | 'alpine-glide';
  subtitles: SubtitleCue[];
}

export interface OpticalSettings {
  refractionStrength: number; // 0.0 to 2.2
  bevelDepth: number; // 18 to 96 px
  chromaticDispersion: number; // 0.0 to 1.8
  rippleAmplitude: number; // 0.0 to 1.5
  cornerRadius: number; // 12 to 48 px
  edgeMagnification: number; // 0.0 to 0.35
  showCalibrationGrid: boolean;
  showLoupe: boolean;
  enablePerimeterFrame: boolean;
}

export type VoiceActionId =
  | 'play'
  | 'pause'
  | 'toggle-play'
  | 'seek-forward'
  | 'seek-back'
  | 'mute'
  | 'unmute'
  | 'next-media'
  | 'prev-media'
  | 'toggle-ar'
  | 'toggle-subtitles'
  | 'toggle-grid'
  | 'toggle-loupe'
  | 'refraction-up'
  | 'refraction-down'
  | 'fullscreen';

export interface CustomVoiceCommand {
  id: string;
  phrase: string;
  lang: 'es' | 'en';
  action: VoiceActionId;
}

export interface Bookmark {
  id: string;
  mediaId: string;
  time: number;
  label: string;
  createdAt: string;
}

export type AppSection = 'player' | 'library' | 'subtitles' | 'controls';

export interface StoredPlayerState {
  activeMediaId: string;
  positions: Record<string, number>;
  bookmarks: Bookmark[];
  customStreams: MediaItem[];
  subtitleOverrides: Record<string, { sourceLang: string; targetLang: string; cues: SubtitleCue[] }>;
  opticalSettings: OpticalSettings;
  soundEnabled: boolean;
  subtitlesEnabled: boolean;
  bilingualSubtitles: boolean;
  targetLang: string;
  voiceCommands: CustomVoiceCommand[];
}

export interface GlassRectUniform {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  strength?: number;
  isLoupe?: boolean;
}
