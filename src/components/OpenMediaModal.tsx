import React, { useRef, useState } from 'react';
import { FolderOpen, Film, Link2, X } from 'lucide-react';
import type { MediaItem } from '../types';

interface OpenMediaModalProps {
  onClose: () => void;
  onAddMediaList: (items: MediaItem[]) => void;
}

const VIDEO_EXT_RE = /\.(mp4|mkv|webm|mov|avi|m4v|3gp|ts|ogg|ogv)$/i;

export function buildLocalMediaItem(file: File, index = 0): MediaItem {
  const blobUrl = URL.createObjectURL(file);
  const cleanTitle = file.name.replace(/\.[^.]+$/, '');
  const ext = file.name.split('.').pop()?.toUpperCase() || 'VIDEO';
  const sizeMb = Math.max(0.1, file.size / (1024 * 1024)).toFixed(1);
  return {
    id: `local-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    director: 'Dispositivo',
    category: 'Mis videos',
    year: String(new Date().getFullYear()),
    resolutionLabel: 'Auto-detección',
    codecLabel: `${ext} · ${sizeMb} MB`,
    fps: 60,
    audioLabel: 'Original',
    duration: 60,
    description: `Video local cargado en play y (${sizeMb} MB).`,
    sourceKind: 'local-file',
    posterUrl: '/src/assets/images/cinema_orbital_station_1798678402702.jpg',
    videoUrl: blobUrl,
    accentHex: '#7DD3FC',
    motionPreset: 'orbit-pan',
    subtitles: [],
  };
}

export const OpenMediaModal: React.FC<OpenMediaModalProps> = ({ onClose, onAddMediaList }) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const folderRef = useRef<HTMLInputElement | null>(null);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const valid = Array.from(fileList).filter(
      (f) => f.type.startsWith('video/') || VIDEO_EXT_RE.test(f.name)
    );
    if (valid.length === 0) {
      setError('No se encontraron archivos de video válidos (MP4, MKV, WebM, MOV, AVI, 3GP).');
      return;
    }
    const items = valid.map((f, i) => buildLocalMediaItem(f, i));
    onAddMediaList(items);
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
    onAddMediaList([
      {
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
        description: 'Transmisión cargada directamente en play y.',
        sourceKind: 'stream-url',
        posterUrl: '/src/assets/images/cinema_tokyo_glass_1798678401224.jpg',
        videoUrl: trimmed,
        accentHex: '#7DD3FC',
        motionPreset: 'atrium-rise',
        subtitles: [],
      },
    ]);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Abrir videos"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#0B0F17] border border-white/15 p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <h2 className="font-display text-lg font-semibold text-white">
            Abrir videos del dispositivo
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

        <div className="mt-5 space-y-5">
          {/* Multi-file video picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2 px-4 py-6 rounded-xl border border-dashed border-sky-300/35 bg-sky-300/[0.06] hover:bg-sky-300/[0.12] text-xs font-medium text-white transition-colors cursor-pointer text-center"
            >
              <Film className="w-5 h-5 text-sky-300" />
              <span>Seleccionar uno o varios videos</span>
              <span className="text-[11px] text-slate-400 font-normal">MP4, MKV, MOV, WebM, AVI</span>
            </button>

            <button
              type="button"
              onClick={() => folderRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2 px-4 py-6 rounded-xl border border-dashed border-white/20 bg-white/[0.03] hover:bg-white/[0.08] text-xs font-medium text-slate-200 transition-colors cursor-pointer text-center"
            >
              <FolderOpen className="w-5 h-5 text-slate-300" />
              <span>Importar carpeta completa</span>
              <span className="text-[11px] text-slate-400 font-normal">Todos los videos adentro</span>
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            multiple
            accept="video/*,.mp4,.mkv,.webm,.mov,.avi,.m4v,.3gp,.ts,.ogg,.ogv"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <input
            ref={folderRef}
            type="file"
            multiple
            accept="video/*,.mp4,.mkv,.webm,.mov,.avi,.m4v,.3gp,.ts,.ogg,.ogv"
            webkitdirectory=""
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {/* Direct stream URL */}
          <form onSubmit={handleStreamSubmit} className="space-y-3 pt-4 border-t border-white/10">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Link2 className="w-3.5 h-3.5" />
              <span>O reproducir desde una URL de streaming (HTTPS)</span>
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
              placeholder="https://ejemplo.com/video.mp4"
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
