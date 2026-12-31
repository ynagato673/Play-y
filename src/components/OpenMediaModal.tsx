import React, { useRef, useState } from 'react';
import { FolderOpen, Link2, X } from 'lucide-react';
import type { MediaItem } from '../types';

interface OpenMediaModalProps {
  onClose: () => void;
  onAddMedia: (item: MediaItem) => void;
}

export const OpenMediaModal: React.FC<OpenMediaModalProps> = ({ onClose, onAddMedia }) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  const handleLocalFile = (file: File) => {
    if (!file.type.startsWith('video/')) {
      setError('Selecciona un archivo de video válido (MP4, WebM, MOV o MKV).');
      return;
    }
    const blobUrl = URL.createObjectURL(file);
    const cleanTitle = file.name.replace(/\.[^.]+$/, '');
    const ext = file.name.split('.').pop()?.toUpperCase() || 'VIDEO';
    const item: MediaItem = {
      id: `local-${Date.now()}`,
      title: cleanTitle,
      director: 'Archivo local',
      category: 'Reproducción directa',
      year: String(new Date().getFullYear()),
      resolutionLabel: 'Auto-detección',
      codecLabel: ext,
      fps: 60,
      audioLabel: 'Estéreo / Espacial',
      duration: 60,
      description: `Archivo local cargado en el reproductor óptico Liquid Glass 360° (${Math.round(file.size / 1024 / 1024)} MB).`,
      sourceKind: 'local-file',
      posterUrl: '/src/assets/images/cinema_orbital_station_1798678402702.jpg',
      videoUrl: blobUrl,
      accentHex: '#7DD3FC',
      motionPreset: 'orbit-pan',
      subtitles: [
        {
          id: `loc-1-${Date.now()}`,
          start: 0,
          end: 8,
          original: `Reproduciendo ${cleanTitle}. Puedes generar subtítulos inteligentes con IA desde la pestaña Subtítulos IA.`,
          translation: `Playing ${cleanTitle}. You can generate AI smart subtitles from the Subtitles tab.`,
        },
      ],
    };
    onAddMedia(item);
    onClose();
  };

  const handleStreamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://')) {
      setError('Introduce una URL válida que empiece por https://');
      return;
    }
    const cleanTitle = title.trim() || 'Stream de alta velocidad';
    const item: MediaItem = {
      id: `stream-${Date.now()}`,
      title: cleanTitle,
      director: 'Streaming directo',
      category: 'Red',
      year: String(new Date().getFullYear()),
      resolutionLabel: 'Adaptativo',
      codecLabel: trimmed.includes('.webm') ? 'VP9 / AV1' : 'H.264 / HEVC',
      fps: 60,
      audioLabel: 'Estéreo / Espacial',
      duration: 120,
      description: 'Transmisión cargada directamente en el motor óptico Liquid Glass 360°.',
      sourceKind: 'stream-url',
      posterUrl: '/src/assets/images/cinema_tokyo_glass_1798678401224.jpg',
      videoUrl: trimmed,
      accentHex: '#7DD3FC',
      motionPreset: 'atrium-rise',
      subtitles: [
        {
          id: `str-1-${Date.now()}`,
          start: 0,
          end: 10,
          original: `Transmitiendo ${cleanTitle} con refracción Liquid Glass 360°.`,
          translation: `Streaming ${cleanTitle} with 360° Liquid Glass refraction.`,
        },
      ],
    };
    onAddMedia(item);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Abrir medio"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#0B0F17] border border-white/15 p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <h2 className="font-display text-lg font-semibold text-white">
            Abrir archivo o streaming
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          {/* Local video picker */}
          <div>
            <p className="text-xs text-slate-400 mb-2.5">
              Archivo local (MP4, WebM, MOV, MKV)
            </p>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-7 rounded-xl border border-dashed border-white/20 bg-white/[0.03] hover:bg-white/[0.06] text-sm text-slate-200 transition-colors cursor-pointer"
            >
              <FolderOpen className="w-5 h-5 text-sky-300" />
              Seleccionar video desde tu dispositivo
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleLocalFile(file);
              }}
            />
          </div>

          {/* Direct stream URL */}
          <form onSubmit={handleStreamSubmit} className="space-y-3 pt-4 border-t border-white/10">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Link2 className="w-3.5 h-3.5" />
              <span>URL directa de streaming (HTTPS)</span>
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título opcional"
              className="w-full rounded-xl bg-[#06090F] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
            />
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://ejemplo.com/video-8k.mp4"
              className="w-full rounded-xl bg-[#06090F] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
            />

            {error && <p className="text-xs text-amber-200">{error}</p>}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F4F6F9] text-[#050608] hover:bg-white transition-colors cursor-pointer"
              >
                Reproducir stream
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
