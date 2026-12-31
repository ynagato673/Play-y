import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark as BookmarkIcon,
  Camera,
  ChevronLeft,
  ChevronRight,
  Maximize,
  Mic,
  MicOff,
  Minimize,
  Move,
  Pause,
  Play,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Subtitles,
  Volume2,
  VolumeX,
  AudioWaveform,
} from 'lucide-react';
import { LiquidGlassViewport } from './components/LiquidGlassViewport';
import { OpticalLabPanel } from './components/OpticalLabPanel';
import { SubtitlesWorkspace } from './components/SubtitlesWorkspace';
import { VoiceGesturesWorkspace } from './components/VoiceGesturesWorkspace';
import { LibraryWorkspace } from './components/LibraryWorkspace';
import { OpenMediaModal, buildLocalMediaItem } from './components/OpenMediaModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SHOWCASE_MEDIA } from './lib/mediaLibrary';
import { loadStoredState, saveStoredState } from './lib/storage';
import { soundEngine } from './lib/soundEngine';
import { useVoiceCommands } from './lib/useVoiceCommands';
import { useHandMotionGestures } from './lib/useHandMotionGestures';
import type {
  AppSection,
  CustomVoiceCommand,
  GlassRectUniform,
  MediaItem,
  OpticalSettings,
  StoredPlayerState,
  SubtitleCue,
  VoiceActionId,
} from './types';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export default function App() {
  const [stored, setStored] = useState<StoredPlayerState>(() => loadStoredState());
  const [activeSection, setActiveSection] = useState<AppSection>('player');
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState<number>(() => stored.positions[stored.activeMediaId] || 0);
  const [duration, setDuration] = useState<number>(96);
  const [volume, setVolume] = useState<number>(0.85);
  const [muted, setMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [showOpticalPanel, setShowOpticalPanel] = useState<boolean>(false);
  const [showOpenModal, setShowOpenModal] = useState<boolean>(false);
  const [spatialMode, setSpatialMode] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [landscapeMode, setLandscapeMode] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [videoCorsFallback, setVideoCorsFallback] = useState<boolean>(false);
  const [toast, setToast] = useState<string>('');
  const [voiceLang, setVoiceLang] = useState<'es-ES' | 'en-US'>('es-ES');
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  // AR Camera & Gesture State
  const [arCameraActive, setArCameraActive] = useState<boolean>(false);
  const [cameraGesturesEnabled, setCameraGesturesEnabled] = useState<boolean>(false);
  const [arStream, setArStream] = useState<MediaStream | null>(null);

  // Zero-re-render pointer ref for 60fps WebGL parallax & spatial tilt
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const controlsTimerRef = useRef<number | null>(null);
  const loupeRafRef = useRef<number | null>(null);

  // Draggable Liquid Glass Optical Loupe position (normalized fraction inside stage)
  const [loupePos, setLoupePos] = useState<{ x: number; y: number }>({ x: 0.72, y: 0.34 });
  const loupeLivePosRef = useRef<{ x: number; y: number }>({ x: 0.72, y: 0.34 });
  const loupeDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  // Air swipe gesture tracking
  const swipeRef = useRef<{ startX: number; startY: number; moved: boolean } | null>(null);

  // Refs for DOM-to-WebGL 360° Liquid Glass rectangle sync (zero React re-renders!)
  const stageRef = useRef<HTMLDivElement | null>(null);
  const deckRef = useRef<HTMLDivElement | null>(null);
  const subtitleRef = useRef<HTMLDivElement | null>(null);
  const loupeRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const glassRectsRef = useRef<GlassRectUniform[]>([]);

  // Combine showcase + local/custom streams (note: blob URLs are session-scoped)
  const [sessionMedia, setSessionMedia] = useState<MediaItem[]>([]);
  const allMedia = useMemo(() => {
    return [...sessionMedia, ...stored.customStreams, ...SHOWCASE_MEDIA];
  }, [sessionMedia, stored.customStreams]);

  const activeMedia = useMemo(() => {
    return allMedia.find((m) => m.id === stored.activeMediaId) || SHOWCASE_MEDIA[0];
  }, [allMedia, stored.activeMediaId]);

  const activeCues: SubtitleCue[] = useMemo(() => {
    return stored.subtitleOverrides[activeMedia.id]?.cues || activeMedia.subtitles;
  }, [stored.subtitleOverrides, activeMedia]);

  const currentCue = useMemo(() => {
    if (!stored.subtitlesEnabled) return null;
    return activeCues.find((c) => currentTime >= c.start && currentTime <= c.end) || null;
  }, [activeCues, currentTime, stored.subtitlesEnabled]);

  const activeBookmarks = useMemo(() => {
    return stored.bookmarks.filter((b) => b.mediaId === activeMedia.id);
  }, [stored.bookmarks, activeMedia.id]);

  const isRealVideo = Boolean(activeMedia.videoUrl);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  // Persist state locally
  useEffect(() => {
    saveStoredState(stored);
  }, [stored]);

  // Sync sound engine toggle
  useEffect(() => {
    soundEngine.setEnabled(stored.soundEnabled);
  }, [stored.soundEnabled]);

  // Reset duration when active media changes
  useEffect(() => {
    setDuration(activeMedia.duration || 90);
    setCurrentTime(stored.positions[activeMedia.id] || 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMedia.id]);

  // Showcase clock playback loop
  useEffect(() => {
    if (isRealVideo || !isPlaying) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = ((now - last) / 1000) * playbackRate;
      last = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        return next >= duration ? 0 : next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [isRealVideo, isPlaying, playbackRate, duration]);

  // Periodically save playback position locally (debounced every 2s)
  useEffect(() => {
    const id = window.setTimeout(() => {
      setStored((prev) => {
        if (Math.abs((prev.positions[activeMedia.id] || 0) - currentTime) < 1.5) return prev;
        return {
          ...prev,
          positions: { ...prev.positions, [activeMedia.id]: currentTime },
        };
      });
    }, 1800);
    return () => window.clearTimeout(id);
  }, [currentTime, activeMedia.id]);

  // Sync real <video> element play/pause/volume/rate
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !isRealVideo) return;
    v.volume = muted ? 0 : volume;
    v.muted = muted;
    v.playbackRate = playbackRate;
    if (isPlaying) {
      void v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [isRealVideo, isPlaying, volume, muted, playbackRate, activeMedia.videoUrl, videoCorsFallback]);

  // Stop AR camera stream cleanly on unmount or when both AR & camera gestures are off
  const ensureCameraStream = useCallback(async (): Promise<MediaStream | null> => {
    if (arStream) return arStream;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      setArStream(stream);
      return stream;
    } catch {
      notify('No se pudo acceder a la cámara. Revisa los permisos del navegador.');
      return null;
    }
  }, [arStream, notify]);

  const stopCameraIfUnused = useCallback(
    (nextAr: boolean, nextGestures: boolean) => {
      if (!nextAr && !nextGestures && arStream) {
        arStream.getTracks().forEach((t) => t.stop());
        setArStream(null);
      }
    },
    [arStream]
  );

  const handleToggleArCamera = useCallback(async () => {
    if (arCameraActive) {
      setArCameraActive(false);
      setSpatialMode(false);
      soundEngine.playModeShift(false);
      stopCameraIfUnused(false, cameraGesturesEnabled);
      notify('Cámara AR desactivada');
    } else {
      const s = await ensureCameraStream();
      if (s) {
        setArCameraActive(true);
        setSpatialMode(true);
        soundEngine.playModeShift(true);
        notify('Modo AR con refracción Liquid Glass en vivo activo');
      }
    }
  }, [arCameraActive, cameraGesturesEnabled, ensureCameraStream, stopCameraIfUnused, notify]);

  const handleToggleCameraGestures = useCallback(async () => {
    if (cameraGesturesEnabled) {
      setCameraGesturesEnabled(false);
      soundEngine.playGlassTap(0.85);
      stopCameraIfUnused(arCameraActive, false);
      notify('Gestos por cámara en pausa');
    } else {
      const s = await ensureCameraStream();
      if (s) {
        setCameraGesturesEnabled(true);
        soundEngine.playModeShift(true);
        notify('Gestos de mano por cámara activados');
      }
    }
  }, [cameraGesturesEnabled, arCameraActive, ensureCameraStream, stopCameraIfUnused, notify]);

  useEffect(() => {
    return () => {
      arStream?.getTracks().forEach((t) => t.stop());
    };
  }, [arStream]);

  // Measure real floating DOM glass rectangles and feed them to WebGL shader
  const measureGlassRects = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const sRect = stage.getBoundingClientRect();
    if (sRect.width < 10 || sRect.height < 10) return;

    const next: GlassRectUniform[] = [];

    if (deckRef.current) {
      const r = deckRef.current.getBoundingClientRect();
      next.push({
        x: r.left - sRect.left,
        y: r.top - sRect.top,
        width: r.width,
        height: r.height,
        radius: Math.min(28, stored.opticalSettings.cornerRadius),
        strength: 1.05,
        isLoupe: false,
      });
    }

    if (subtitleRef.current) {
      const r = subtitleRef.current.getBoundingClientRect();
      next.push({
        x: r.left - sRect.left,
        y: r.top - sRect.top,
        width: r.width,
        height: r.height,
        radius: 20,
        strength: 0.92,
        isLoupe: false,
      });
    }

    if (loupeRef.current && stored.opticalSettings.showLoupe) {
      const r = loupeRef.current.getBoundingClientRect();
      next.push({
        x: r.left - sRect.left,
        y: r.top - sRect.top,
        width: r.width,
        height: r.height,
        radius: stored.opticalSettings.cornerRadius,
        strength: 1.32,
        isLoupe: true,
      });
    }

    glassRectsRef.current = next;
  }, [stored.opticalSettings.cornerRadius, stored.opticalSettings.showLoupe]);

  useLayoutEffect(() => {
    if (activeSection !== 'player') return;
    measureGlassRects();
    const ro = new ResizeObserver(measureGlassRects);
    if (stageRef.current) ro.observe(stageRef.current);
    if (deckRef.current) ro.observe(deckRef.current);
    if (subtitleRef.current) ro.observe(subtitleRef.current);
    if (loupeRef.current) ro.observe(loupeRef.current);
    window.addEventListener('resize', measureGlassRects);
    window.addEventListener('orientationchange', measureGlassRects);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureGlassRects);
      window.removeEventListener('orientationchange', measureGlassRects);
    };
  }, [activeSection, measureGlassRects, currentCue, stored.opticalSettings.showLoupe, stored.opticalSettings.cornerRadius, loupePos, isFullscreen, landscapeMode]);

  // Actions
  const seekTo = useCallback(
    (time: number) => {
      const clamped = Math.max(0, Math.min(time, duration));
      setCurrentTime(clamped);
      if (isRealVideo && videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
    },
    [duration, isRealVideo]
  );

  const selectMedia = useCallback(
    (id: string, seekTime?: number) => {
      soundEngine.playGlassTap(1.08);
      setStored((prev) => ({ ...prev, activeMediaId: id }));
      setActiveSection('player');
      setIsPlaying(true);
      if (typeof seekTime === 'number') {
        window.setTimeout(() => setCurrentTime(seekTime), 30);
      }
    },
    []
  );

  const stepMedia = useCallback(
    (dir: 1 | -1) => {
      const idx = allMedia.findIndex((m) => m.id === activeMedia.id);
      const nextIdx = (idx + dir + allMedia.length) % allMedia.length;
      const target = allMedia[nextIdx];
      selectMedia(target.id);
      notify(`Reproduciendo: ${target.title}`);
    },
    [allMedia, activeMedia.id, selectMedia, notify]
  );

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
    if (landscapeMode || isFullscreen) {
      controlsTimerRef.current = window.setTimeout(() => {
        if (isPlaying) setControlsVisible(false);
      }, 3400);
    }
  }, [landscapeMode, isFullscreen, isPlaying]);

  useEffect(() => {
    if (!landscapeMode && !isFullscreen) {
      setControlsVisible(true);
      if (controlsTimerRef.current) window.clearTimeout(controlsTimerRef.current);
    } else {
      revealControls();
    }
  }, [landscapeMode, isFullscreen, revealControls]);

  const toggleLandscape = useCallback(async () => {
    const next = !landscapeMode;
    setLandscapeMode(next);
    soundEngine.playModeShift(next);
    const orientation = screen.orientation as unknown as {
      lock?: (mode: string) => Promise<void>;
      unlock?: () => void;
    };

    if (next) {
      try {
        await stageRef.current?.requestFullscreen?.();
      } catch {
        // Fallback smoothly to CSS landscape-cinema-active fullscreen
      }
      try {
        await orientation?.lock?.('landscape');
      } catch {
        // Supported mainly on installed Android/PWA/APK WebView
      }
      notify('Vista horizontal activada');
    } else {
      try {
        orientation?.unlock?.();
      } catch {
        // ignore
      }
      if (document.fullscreenElement) {
        await document.exitFullscreen?.().catch(() => {});
      }
    }
  }, [landscapeMode, notify]);

  const toggleFullscreen = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {
        setLandscapeMode((v) => !v);
      });
    } else {
      void document.exitFullscreen?.().catch(() => {});
      setLandscapeMode(false);
    }
  }, []);

  useEffect(() => {
    const onFs = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) {
        const orientation = screen.orientation as unknown as { unlock?: () => void };
        try {
          orientation?.unlock?.();
        } catch {
          // ignore
        }
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    setVideoCorsFallback(false);
  }, [activeMedia.id]);

  const updateOptics = useCallback((next: OpticalSettings) => {
    setStored((prev) => ({ ...prev, opticalSettings: next }));
  }, []);

  // Unified Voice & Gesture Action Dispatcher
  const executeAction = useCallback(
    (action: VoiceActionId, label?: string) => {
      soundEngine.playVoiceChime(true);
      switch (action) {
        case 'play':
          setIsPlaying(true);
          break;
        case 'pause':
          setIsPlaying(false);
          break;
        case 'toggle-play':
          setIsPlaying((p) => !p);
          break;
        case 'seek-forward':
          seekTo(currentTime + 10);
          break;
        case 'seek-back':
          seekTo(currentTime - 10);
          break;
        case 'mute':
          setMuted(true);
          break;
        case 'unmute':
          setMuted(false);
          break;
        case 'next-media':
          stepMedia(1);
          break;
        case 'prev-media':
          stepMedia(-1);
          break;
        case 'toggle-ar':
          void handleToggleArCamera();
          break;
        case 'toggle-subtitles':
          setStored((prev) => ({ ...prev, subtitlesEnabled: !prev.subtitlesEnabled }));
          break;
        case 'toggle-grid':
          setStored((prev) => ({
            ...prev,
            opticalSettings: {
              ...prev.opticalSettings,
              showCalibrationGrid: !prev.opticalSettings.showCalibrationGrid,
            },
          }));
          break;
        case 'toggle-loupe':
          setStored((prev) => ({
            ...prev,
            opticalSettings: {
              ...prev.opticalSettings,
              showLoupe: !prev.opticalSettings.showLoupe,
            },
          }));
          break;
        case 'refraction-up':
          setStored((prev) => ({
            ...prev,
            opticalSettings: {
              ...prev.opticalSettings,
              refractionStrength: Math.min(2.2, Number((prev.opticalSettings.refractionStrength + 0.25).toFixed(2))),
            },
          }));
          break;
        case 'refraction-down':
          setStored((prev) => ({
            ...prev,
            opticalSettings: {
              ...prev.opticalSettings,
              refractionStrength: Math.max(0.2, Number((prev.opticalSettings.refractionStrength - 0.25).toFixed(2))),
            },
          }));
          break;
        case 'fullscreen':
          toggleFullscreen();
          break;
      }
      if (label) notify(`Ejecutado: "${label}"`);
    },
    [currentTime, seekTo, stepMedia, handleToggleArCamera, toggleFullscreen, notify]
  );

  const voice = useVoiceCommands({
    commands: stored.voiceCommands,
    lang: voiceLang,
    onAction: executeAction,
  });

  const handGestures = useHandMotionGestures({
    enabled: cameraGesturesEnabled,
    stream: arStream,
    onGesture: (gesture) => {
      soundEngine.playGesturePulse();
      if (gesture === 'swipe-right') {
        seekTo(currentTime + 10);
        notify('Gesto aéreo: +10 s');
      } else if (gesture === 'swipe-left') {
        seekTo(currentTime - 10);
        notify('Gesto aéreo: −10 s');
      } else {
        setIsPlaying((p) => !p);
        notify('Gesto aéreo: reproducir / pausa');
      }
    },
  });

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        soundEngine.playGlassTap();
        setIsPlaying((p) => !p);
      } else if (e.code === 'ArrowRight') {
        seekTo(currentTime + 5);
        soundEngine.playScrubTick((currentTime + 5) / duration);
      } else if (e.code === 'ArrowLeft') {
        seekTo(currentTime - 5);
        soundEngine.playScrubTick((currentTime - 5) / duration);
      } else if (e.key === 'm' || e.key === 'M') {
        setMuted((m) => !m);
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === 'g' || e.key === 'G') {
        setStored((prev) => ({
          ...prev,
          opticalSettings: {
            ...prev.opticalSettings,
            showCalibrationGrid: !prev.opticalSettings.showCalibrationGrid,
          },
        }));
        notify('Cuadrícula óptica alternada');
      } else if (e.key === 'l' || e.key === 'L') {
        setStored((prev) => ({
          ...prev,
          opticalSettings: {
            ...prev.opticalSettings,
            showLoupe: !prev.opticalSettings.showLoupe,
          },
        }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTime, duration, seekTo, toggleFullscreen, notify]);

  // Smooth zero-re-render dragging of the Optical Liquid Glass Loupe
  const onLoupePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    loupeDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: loupeLivePosRef.current.x,
      origY: loupeLivePosRef.current.y,
    };
  };

  const onLoupePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!loupeDragRef.current || !stageRef.current || !loupeRef.current) return;
    e.stopPropagation();
    const sRect = stageRef.current.getBoundingClientRect();
    const dx = (e.clientX - loupeDragRef.current.startX) / sRect.width;
    const dy = (e.clientY - loupeDragRef.current.startY) / sRect.height;
    const nx = Math.max(0.14, Math.min(0.86, loupeDragRef.current.origX + dx));
    const ny = Math.max(0.18, Math.min(0.72, loupeDragRef.current.origY + dy));
    loupeLivePosRef.current = { x: nx, y: ny };
    loupeRef.current.style.left = `${nx * 100}%`;
    loupeRef.current.style.top = `${ny * 100}%`;
    if (loupeRafRef.current === null) {
      loupeRafRef.current = requestAnimationFrame(() => {
        loupeRafRef.current = null;
        measureGlassRects();
      });
    }
  };

  const onLoupePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (loupeDragRef.current) {
      e.stopPropagation();
      loupeDragRef.current = null;
      setLoupePos({ ...loupeLivePosRef.current });
    }
  };

  // Pointer parallax & Air Swipe Gestures on stage (zero React re-render on move!)
  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sRect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - sRect.left) / sRect.width) * 2 - 1;
    const ny = ((e.clientY - sRect.top) / sRect.height) * 2 - 1;
    pointerRef.current.x = nx;
    pointerRef.current.y = ny;

    if (spatialMode && stageRef.current) {
      stageRef.current.style.transform = `rotateX(${(-ny * 3.8).toFixed(2)}deg) rotateY(${(nx * 4.8).toFixed(2)}deg)`;
    }

    if (swipeRef.current && Math.hypot(e.clientX - swipeRef.current.startX, e.clientY - swipeRef.current.startY) > 16) {
      swipeRef.current.moved = true;
    }
  };

  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    revealControls();
    if ((e.target as HTMLElement).closest('button, input, aside, [data-loupe]')) return;
    swipeRef.current = { startX: e.clientX, startY: e.clientY, moved: false };
  };

  const onStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const sw = swipeRef.current;
    swipeRef.current = null;
    if (!sw) return;
    const dx = e.clientX - sw.startX;
    const dy = e.clientY - sw.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (absX > 72 && absX > absY * 1.4) {
      soundEngine.playGesturePulse();
      const delta = dx > 0 ? 10 : -10;
      seekTo(currentTime + delta);
      notify(`Gesto: ${delta > 0 ? '+10 s' : '−10 s'}`);
    } else if (absY > 68 && absY > absX * 1.4 && stageRef.current) {
      soundEngine.playGesturePulse();
      const sRect = stageRef.current.getBoundingClientRect();
      const onRightHalf = sw.startX > sRect.left + sRect.width * 0.5;
      if (onRightHalf) {
        const nextVol = Math.max(0, Math.min(1, volume + (dy < 0 ? 0.15 : -0.15)));
        setVolume(nextVol);
        setMuted(false);
        notify(`Volumen: ${Math.round(nextVol * 100)}%`);
      } else {
        const nextRef = Math.max(
          0.2,
          Math.min(2.2, Number((stored.opticalSettings.refractionStrength + (dy < 0 ? 0.2 : -0.2)).toFixed(2)))
        );
        updateOptics({ ...stored.opticalSettings, refractionStrength: nextRef });
        notify(`Refracción: ${nextRef.toFixed(2)}×`);
      }
    }
  };

  // Add one or multiple local video files or streams
  const handleAddMediaList = (items: MediaItem[]) => {
    if (items.length === 0) return;
    const locals = items.filter((i) => i.sourceKind === 'local-file');
    const streams = items.filter((i) => i.sourceKind !== 'local-file');

    if (locals.length > 0) {
      setSessionMedia((prev) => [...locals, ...prev]);
    }
    if (streams.length > 0) {
      setStored((prev) => ({
        ...prev,
        customStreams: [...streams, ...prev.customStreams],
      }));
    }

    const first = items[0];
    selectMedia(first.id, 0);
    notify(items.length === 1 ? `Cargado: ${first.title}` : `${items.length} videos añadidos a play y`);
  };

  // Drag-and-drop one or multiple video files directly onto player stage
  const handleDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files || []).filter(
      (f) => f.type.startsWith('video/') || /\.(mp4|mkv|webm|mov|avi|m4v|3gp|ts|ogg)$/i.test(f.name)
    );
    if (files.length === 0) return;
    handleAddMediaList(files.map((f, i) => buildLocalMediaItem(f, i)));
  };

  const handleAddBookmark = () => {
    soundEngine.playGlassTap(1.22);
    const next = {
      id: `bm-${Date.now()}`,
      mediaId: activeMedia.id,
      time: currentTime,
      label: `Escena ${formatTime(currentTime)}`,
      createdAt: new Date().toISOString(),
    };
    setStored((prev) => ({ ...prev, bookmarks: [next, ...prev.bookmarks] }));
    notify(`Marcador guardado en ${formatTime(currentTime)}`);
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(stored, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'play-y-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    notify('Copia local exportada');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as StoredPlayerState;
      if (!parsed || typeof parsed !== 'object') throw new Error('Invalid');
      setStored((prev) => ({ ...prev, ...parsed }));
      notify('Copia local importada correctamente');
    } catch {
      notify('El archivo de copia no es válido.');
    }
  };

  const handleAddVoiceCommand = (cmd: Omit<CustomVoiceCommand, 'id'>) => {
    soundEngine.playGlassTap(1.15);
    setStored((prev) => ({
      ...prev,
      voiceCommands: [{ ...cmd, id: `cmd-${Date.now()}` }, ...prev.voiceCommands],
    }));
    notify(`Comando "${cmd.phrase}" guardado`);
  };

  const navItems: Array<{ id: AppSection; label: string }> = [
    { id: 'player', label: 'Reproductor' },
    { id: 'library', label: 'Biblioteca' },
    { id: 'subtitles', label: 'Subtítulos IA' },
    { id: 'controls', label: 'Voz y Gestos' },
  ];

  return (
    <div className="min-h-screen bg-[#050608] text-[#F4F6F9] flex flex-col">
      {/* Native <video> element sampled by WebGL (or shown directly if remote host blocks CORS) */}
      {isRealVideo && !videoCorsFallback && (
        <video
          ref={videoRef}
          src={activeMedia.videoUrl}
          crossOrigin={activeMedia.sourceKind === 'local-file' ? undefined : 'anonymous'}
          playsInline
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (Number.isFinite(v.duration) && v.duration > 0) setDuration(v.duration);
            if (v.videoWidth > 0 && v.videoHeight > 0 && activeMedia.sourceKind === 'local-file') {
              const resStr = `${v.videoWidth} × ${v.videoHeight}`;
              setSessionMedia((prev) =>
                prev.map((m) => (m.id === activeMedia.id ? { ...m, resolutionLabel: resStr, duration: v.duration || m.duration } : m))
              );
            }
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => setIsPlaying(false)}
          className="hidden"
          aria-hidden="true"
        />
      )}

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 h-16 px-6 flex items-center justify-between gap-8 bg-[#050608]/88 backdrop-blur-md border-b border-white/[0.08]">
        <button
          type="button"
          onClick={() => setActiveSection('player')}
          className="flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <img
            src="/play-y-logo.png"
            alt="play y"
            className="w-7 h-7 rounded-lg object-cover border border-white/15"
          />
          play y
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundEngine.playGlassTap(active ? 0.95 : 1.05);
                  setActiveSection(item.id);
                }}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-[19px] h-[2px] bg-sky-300" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playGlassTap(1.05);
              setShowOpenModal(true);
            }}
            className="px-4 py-2 text-xs font-semibold text-[#050608] bg-[#F4F6F9] hover:bg-white rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Abrir medio
          </button>
        </div>
      </header>

      {/* Mobile section nav */}
      <nav className="md:hidden flex items-center gap-5 px-6 py-2.5 border-b border-white/[0.07] overflow-x-auto text-xs font-medium">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveSection(item.id)}
            className={`whitespace-nowrap shrink-0 pb-1 transition-colors ${
              activeSection === item.id
                ? 'text-white border-b border-sky-300'
                : 'text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Main Content */}
      <main className="flex-1">
        {activeSection === 'player' && (
          <div className="px-4 sm:px-6 pt-5 pb-12 max-w-[1480px] mx-auto">
            {/* Primary 360° Liquid Glass Cinema Stage */}
            <div className="spatial-stage">
              <div
                ref={stageRef}
                onPointerMove={onStagePointerMove}
                onPointerDown={onStagePointerDown}
                onPointerUp={onStagePointerUp}
                onDoubleClick={() => {
                  soundEngine.playGlassTap();
                  setIsPlaying((p) => !p);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDropFile}
                style={{
                  borderRadius: landscapeMode ? '0px' : `${stored.opticalSettings.cornerRadius}px`,
                }}
                className={`relative w-full aspect-[16/9] max-h-[calc(100vh-148px)] min-h-[300px] sm:min-h-[420px] overflow-hidden bg-[#070A10] select-none shadow-[0_32px_90px_rgba(0,0,0,0.65)] ${
                  landscapeMode ? 'landscape-cinema-active' : ''
                } ${isDragOver ? 'ring-2 ring-sky-300' : ''}`}
              >
                {/* Native <video> fallback if remote stream forbids WebGL CORS sampling */}
                {isRealVideo && videoCorsFallback ? (
                  <video
                    ref={videoRef}
                    src={activeMedia.videoUrl}
                    playsInline
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      if (Number.isFinite(v.duration) && v.duration > 0) setDuration(v.duration);
                    }}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onEnded={() => setIsPlaying(false)}
                    className="absolute inset-0 w-full h-full object-contain bg-black"
                  />
                ) : (
                  <LiquidGlassViewport
                    media={activeMedia}
                    isPlaying={isPlaying}
                    currentTime={currentTime}
                    optics={stored.opticalSettings}
                    glassRectsRef={glassRectsRef}
                    pointerRef={pointerRef}
                    videoElement={videoRef.current}
                    useVideoTexture={isRealVideo}
                    arCameraActive={arCameraActive}
                    arStream={arStream}
                    onVideoTextureBlocked={() => {
                      setVideoCorsFallback(true);
                      notify('Reproduciendo video con decodificador nativo para máxima fluidez');
                    }}
                  />
                )}

                {/* Gentle top-left cinema scrim for title & crisp metadata */}
                <div
                  className={`pointer-events-none absolute top-0 left-0 right-0 h-28 bg-gradient-to-b from-black/70 via-black/28 to-transparent transition-opacity duration-300 ${
                    controlsVisible ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                <div
                  className={`pointer-events-none absolute top-4 sm:top-6 left-5 sm:left-7 right-5 sm:right-7 flex items-start justify-between gap-4 transition-opacity duration-300 ${
                    controlsVisible ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white drop-shadow-sm">
                      {activeMedia.title}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-200/85 mt-1">
                      {activeMedia.director}
                      <span className="mx-2 opacity-50">·</span>
                      {activeMedia.resolutionLabel}
                      <span className="mx-2 opacity-50">·</span>
                      {activeMedia.codecLabel}
                      <span className="mx-2 opacity-50">·</span>
                      {activeMedia.fps} fps
                      {arCameraActive && (
                        <>
                          <span className="mx-2 opacity-50">·</span>
                          <span className="text-sky-200">Cámara AR activa</span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="pointer-events-auto flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playGlassTap(1.1);
                        setShowOpticalPanel((s) => !s);
                      }}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border backdrop-blur-sm transition-colors cursor-pointer whitespace-nowrap ${
                        showOpticalPanel
                          ? 'bg-sky-300/22 text-white border-sky-200/50'
                          : 'bg-black/45 text-white/90 border-white/18 hover:bg-black/60'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Óptica 360°
                    </button>
                  </div>
                </div>

                {/* Drag-and-drop overlay */}
                {isDragOver && (
                  <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-sm">
                    <p className="font-display text-xl text-white">
                      Suelta tu video para reproducirlo con Liquid Glass 360°
                    </p>
                  </div>
                )}

                {/* Draggable Optical Liquid Glass Loupe / Inspection Lens */}
                {stored.opticalSettings.showLoupe && (
                  <div
                    ref={loupeRef}
                    data-loupe="true"
                    onPointerDown={onLoupePointerDown}
                    onPointerMove={onLoupePointerMove}
                    onPointerUp={onLoupePointerUp}
                    onPointerCancel={onLoupePointerUp}
                    style={{
                      left: `${loupePos.x * 100}%`,
                      top: `${loupePos.y * 100}%`,
                      transform: 'translate(-50%, -50%)',
                      borderRadius: `${stored.opticalSettings.cornerRadius}px`,
                    }}
                    className="hide-short-landscape hidden sm:flex flex-col justify-between absolute z-20 w-[236px] h-[164px] cursor-grab active:cursor-grabbing touch-none border border-white/25 shadow-[0_12px_40px_rgba(0,0,0,0.3)]"
                    aria-label="Lente óptico Liquid Glass 360° arrastrable"
                  >
                    <div className="flex items-center justify-between px-3.5 pt-2.5 text-[11px] text-white/85 drop-shadow">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Move className="w-3 h-3" />
                        Lente 360°
                      </span>
                      <span className="font-mono text-white/75">
                        {stored.opticalSettings.refractionStrength.toFixed(2)}×
                      </span>
                    </div>
                    <div className="px-3.5 pb-2.5 text-[11px] text-white/70 text-right drop-shadow">
                      Arrastra sobre la escena
                    </div>
                  </div>
                )}

                {/* Floating Liquid Glass Subtitle Ribbon (synced to WebGL refraction) */}
                {currentCue && (
                  <div
                    ref={subtitleRef}
                    className={`absolute left-1/2 -translate-x-1/2 z-20 max-w-[min(760px,88%)] rounded-[20px] px-5 sm:px-6 py-2.5 sm:py-3 text-center border border-white/18 pointer-events-none transition-all duration-300 ${
                      controlsVisible ? 'bottom-[120px] sm:bottom-[128px]' : 'bottom-6'
                    }`}
                  >
                    <p className="text-sm sm:text-base font-medium text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)] leading-snug">
                      {currentCue.original}
                    </p>
                    {stored.bilingualSubtitles && currentCue.translation && (
                      <p className="text-xs sm:text-sm text-sky-100/90 mt-1 drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)] leading-snug">
                        {currentCue.translation}
                      </p>
                    )}
                  </div>
                )}

                {/* Floating Holographic Liquid Glass Control Deck (TRUE 360° edge refraction behind this element!) */}
                <div
                  ref={deckRef}
                  style={{
                    borderRadius: `${Math.min(28, stored.opticalSettings.cornerRadius)}px`,
                  }}
                  className={`liquid-glass-dom-shell absolute left-1/2 -translate-x-1/2 bottom-3 sm:bottom-6 z-20 w-[min(920px,calc(100%-1.5rem))] sm:w-[min(920px,calc(100%-2.5rem))] px-4 sm:px-6 pt-3 pb-3 sm:pt-3.5 sm:pb-3.5 border border-white/22 transition-opacity duration-300 ${
                    controlsVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                  }`}
                >
                  {/* Timeline scrubber */}
                  <div className="flex items-center gap-3 mb-2.5">
                    <span className="font-mono text-xs text-white/90 w-11 shrink-0 drop-shadow">
                      {formatTime(currentTime)}
                    </span>
                    <div className="relative flex-1 flex items-center">
                      <input
                        type="range"
                        aria-label="Posición de reproducción"
                        min={0}
                        max={duration}
                        step={0.1}
                        value={Math.min(currentTime, duration)}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          seekTo(v);
                          soundEngine.playScrubTick(v / Math.max(1, duration));
                        }}
                        className="optical-slider w-full"
                      />
                      {activeBookmarks.map((b) => (
                        <span
                          key={b.id}
                          style={{ left: `${Math.min(100, (b.time / Math.max(1, duration)) * 100)}%` }}
                          title={b.label}
                          className="pointer-events-none absolute w-1.5 h-1.5 rounded-full bg-amber-300 -translate-x-1/2"
                        />
                      ))}
                    </div>
                    <span className="font-mono text-xs text-white/75 w-11 text-right shrink-0 drop-shadow">
                      {formatTime(duration)}
                    </span>
                  </div>

                  {/* Controls row */}
                  <div className="flex flex-wrap items-center justify-between gap-y-2 gap-x-4">
                    {/* Left transport group */}
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onClick={() => stepMedia(-1)}
                        aria-label="Anterior"
                        className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playGlassTap(0.92);
                          seekTo(currentTime - 10);
                        }}
                        aria-label="Retroceder 10 segundos"
                        className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playGlassTap(isPlaying ? 0.94 : 1.12);
                          setIsPlaying((p) => !p);
                        }}
                        aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                        className="w-10 h-10 rounded-full bg-white text-[#050608] hover:bg-sky-50 flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
                      >
                        {isPlaying ? <Pause className="w-4 h-4 fill-[#050608]" /> : <Play className="w-4 h-4 fill-[#050608] ml-0.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playGlassTap(1.08);
                          seekTo(currentTime + 10);
                        }}
                        aria-label="Adelantar 10 segundos"
                        className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                      >
                        <RotateCw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepMedia(1)}
                        aria-label="Siguiente"
                        className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>

                      {/* Volume */}
                      <div className="hidden sm:flex items-center gap-2 ml-2">
                        <button
                          type="button"
                          onClick={() => setMuted((m) => !m)}
                          aria-label={muted ? 'Activar sonido' : 'Silenciar'}
                          className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                        >
                          {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                        </button>
                        <input
                          type="range"
                          aria-label="Volumen"
                          min={0}
                          max={1}
                          step={0.05}
                          value={muted ? 0 : volume}
                          onChange={(e) => {
                            setVolume(Number(e.target.value));
                            setMuted(false);
                          }}
                          className="optical-slider w-16"
                        />
                      </div>
                    </div>

                    {/* Right spatial/AI/optical quick controls */}
                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <select
                        aria-label="Velocidad de reproducción"
                        value={playbackRate}
                        onChange={(e) => setPlaybackRate(Number(e.target.value))}
                        className="hidden md:block rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-mono text-white px-2 py-1.5 cursor-pointer"
                      >
                        <option value={0.5} className="bg-[#0B0F17]">0.5×</option>
                        <option value={1} className="bg-[#0B0F17]">1.0×</option>
                        <option value={1.25} className="bg-[#0B0F17]">1.25×</option>
                        <option value={1.5} className="bg-[#0B0F17]">1.5×</option>
                        <option value={2} className="bg-[#0B0F17]">2.0×</option>
                      </select>

                      <button
                        type="button"
                        onClick={handleAddBookmark}
                        title="Guardar marcador"
                        aria-label="Guardar marcador"
                        className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                      >
                        <BookmarkIcon className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playGlassTap();
                          setStored((prev) => ({ ...prev, subtitlesEnabled: !prev.subtitlesEnabled }));
                        }}
                        title="Subtítulos"
                        aria-label="Alternar subtítulos"
                        className={`p-2 rounded-xl transition-colors cursor-pointer ${
                          stored.subtitlesEnabled ? 'bg-white/20 text-white' : 'text-white/75 hover:bg-white/12'
                        }`}
                      >
                        <Subtitles className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleArCamera}
                        title="Modo AR / Cámara en vivo"
                        aria-label="Alternar modo AR"
                        className={`p-2 rounded-xl transition-colors cursor-pointer ${
                          arCameraActive ? 'bg-sky-300/28 text-sky-100' : 'text-white/75 hover:bg-white/12'
                        }`}
                      >
                        <Camera className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playGlassTap(1.1);
                          voice.toggleListening();
                        }}
                        title="Comandos de voz ES/EN"
                        aria-label="Alternar micrófono de voz"
                        className={`p-2 rounded-xl transition-colors cursor-pointer ${
                          voice.isListening ? 'bg-sky-300/28 text-sky-100' : 'text-white/75 hover:bg-white/12'
                        }`}
                      >
                        {voice.isListening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const next = !stored.soundEnabled;
                          soundEngine.setEnabled(next);
                          if (next) soundEngine.playGlassTap(1.2);
                          setStored((prev) => ({ ...prev, soundEnabled: next }));
                          notify(next ? 'Efectos de sonido activos' : 'Efectos de sonido silenciados');
                        }}
                        title="Efectos de sonido de interfaz"
                        aria-label="Alternar efectos de sonido"
                        className={`p-2 rounded-xl transition-colors cursor-pointer ${
                          stored.soundEnabled ? 'text-white/90 hover:bg-white/12' : 'text-white/45 hover:bg-white/12'
                        }`}
                      >
                        <AudioWaveform className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void toggleLandscape()}
                        title="Modo horizontal"
                        aria-label="Alternar vista horizontal"
                        className={`p-2 rounded-xl transition-colors cursor-pointer ${
                          landscapeMode ? 'bg-sky-300/28 text-sky-100' : 'text-white/85 hover:text-white hover:bg-white/12'
                        }`}
                      >
                        <RectangleHorizontal className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={toggleFullscreen}
                        title="Pantalla completa"
                        aria-label="Pantalla completa"
                        className="p-2 rounded-xl text-white/85 hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                      >
                        {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Toast Feedback */}
                {toast && (
                  <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-black/75 backdrop-blur-md border border-white/15 text-xs text-white shadow-lg">
                    {toast}
                  </div>
                )}
              </div>
            </div>

            {/* Clean Film Switcher Strip below stage (proves refraction reacts instantly to any scene change) */}
            <div className="mt-7 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    Escenas de referencia 8K
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Cambia de escena o arrastra la lente para comprobar la refracción óptica en los cuatro bordes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateOptics({
                      ...stored.opticalSettings,
                      showCalibrationGrid: !stored.opticalSettings.showCalibrationGrid,
                    })
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    stored.opticalSettings.showCalibrationGrid
                      ? 'bg-sky-300/15 text-sky-100 border-sky-300/40'
                      : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  {stored.opticalSettings.showCalibrationGrid ? 'Ocultar cuadrícula óptica' : 'Mostrar cuadrícula óptica'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {allMedia.slice(0, 5).map((item) => {
                  const selected = item.id === activeMedia.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectMedia(item.id)}
                      className={`group text-left rounded-xl overflow-hidden transition-colors cursor-pointer border ${
                        selected
                          ? 'border-sky-300/65 bg-white/[0.06]'
                          : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                      }`}
                    >
                      <div className="aspect-video w-full overflow-hidden bg-[#0D111A]">
                        <img
                          src={item.posterUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                      </div>
                      <div className="px-3 py-2.5">
                        <p className="text-xs font-medium text-white truncate">{item.title}</p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {item.codecLabel} · {formatTime(item.duration)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeSection === 'library' && (
          <LibraryWorkspace
            items={allMedia}
            activeMediaId={activeMedia.id}
            positions={stored.positions}
            bookmarks={stored.bookmarks}
            onSelectMedia={selectMedia}
            onRemoveBookmark={(id) =>
              setStored((prev) => ({ ...prev, bookmarks: prev.bookmarks.filter((b) => b.id !== id) }))
            }
            onRemoveCustomStream={(id) => {
              setSessionMedia((prev) => prev.filter((m) => m.id !== id));
              setStored((prev) => ({
                ...prev,
                customStreams: prev.customStreams.filter((m) => m.id !== id),
              }));
            }}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onOpenMedia={() => setShowOpenModal(true)}
          />
        )}

        {activeSection === 'subtitles' && (
          <SubtitlesWorkspace
            media={activeMedia}
            cues={activeCues}
            currentTime={currentTime}
            subtitlesEnabled={stored.subtitlesEnabled}
            bilingualSubtitles={stored.bilingualSubtitles}
            targetLang={stored.targetLang}
            onToggleSubtitles={() =>
              setStored((prev) => ({ ...prev, subtitlesEnabled: !prev.subtitlesEnabled }))
            }
            onToggleBilingual={() =>
              setStored((prev) => ({ ...prev, bilingualSubtitles: !prev.bilingualSubtitles }))
            }
            onTargetLangChange={(lang) => setStored((prev) => ({ ...prev, targetLang: lang }))}
            onSeekTo={(time) => {
              seekTo(time);
              setActiveSection('player');
            }}
            onReplaceCues={(cues, sourceLang, targetLang) =>
              setStored((prev) => ({
                ...prev,
                subtitlesEnabled: true,
                targetLang,
                subtitleOverrides: {
                  ...prev.subtitleOverrides,
                  [activeMedia.id]: { sourceLang, targetLang, cues },
                },
              }))
            }
            onNotify={notify}
          />
        )}

        {activeSection === 'controls' && (
          <VoiceGesturesWorkspace
            commands={stored.voiceCommands}
            voiceSupported={voice.supported}
            isListening={voice.isListening}
            voiceLang={voiceLang}
            lastTranscript={voice.lastTranscript}
            voiceStatus={voice.statusMessage}
            arCameraActive={arCameraActive}
            cameraGesturesEnabled={cameraGesturesEnabled}
            motionEnergy={handGestures.motionEnergy}
            lastGestureLabel={handGestures.lastGestureLabel}
            onVoiceLangChange={(l) => setVoiceLang(l)}
            onToggleListening={voice.toggleListening}
            onTriggerAction={(action, phrase) => executeAction(action, phrase)}
            onAddCommand={handleAddVoiceCommand}
            onDeleteCommand={(id) =>
              setStored((prev) => ({
                ...prev,
                voiceCommands: prev.voiceCommands.filter((c) => c.id !== id),
              }))
            }
            onToggleArCamera={handleToggleArCamera}
            onToggleCameraGestures={handleToggleCameraGestures}
          />
        )}
      </main>

      {/* Optical Lab Side Drawer */}
      {showOpticalPanel && (
        <OpticalLabPanel
          optics={stored.opticalSettings}
          onChange={updateOptics}
          onClose={() => setShowOpticalPanel(false)}
        />
      )}

      {/* Open Local File / Stream URL Modal */}
      {showOpenModal && (
        <OpenMediaModal
          onClose={() => setShowOpenModal(false)}
          onAddMediaList={handleAddMediaList}
        />
      )}

      <OfflineIndicator />

      {/* Minimal Footer */}
      <footer className="border-t border-white/[0.06] px-6 py-5 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3 max-w-[1480px] w-full mx-auto">
        <span>play y — Reproductor óptico espacial</span>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <span className="hidden md:inline">Atajos: Espacio reproducir · ←/→ buscar · G cuadrícula · L lente · F pantalla completa</span>
          <a
            href="/api/download-app"
            download="play-y-android-project.zip"
            className="text-sky-200 hover:text-white underline underline-offset-4 transition-colors whitespace-nowrap"
          >
            Descargar proyecto APK (.zip)
          </a>
        </div>
      </footer>
    </div>
  );
}
