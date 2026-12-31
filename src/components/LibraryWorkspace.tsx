import React, { useRef } from 'react';
import { Bookmark as BookmarkIcon, Download, Play, Trash2, Upload } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import type { Bookmark, MediaItem } from '../types';

interface LibraryWorkspaceProps {
  items: MediaItem[];
  activeMediaId: string;
  positions: Record<string, number>;
  bookmarks: Bookmark[];
  onSelectMedia: (id: string, seekTime?: number) => void;
  onRemoveBookmark: (id: string) => void;
  onRemoveCustomStream: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onOpenMedia: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const LibraryWorkspace: React.FC<LibraryWorkspaceProps> = ({
  items,
  activeMediaId,
  positions,
  bookmarks,
  onSelectMedia,
  onRemoveBookmark,
  onRemoveCustomStream,
  onExportBackup,
  onImportBackup,
  onOpenMedia,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <section className="max-w-6xl mx-auto px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
        <div>
          <p className="text-xs text-slate-400 mb-2">Sincronización local</p>
          <h2 className="font-display text-3xl font-semibold tracking-tight text-white">
            Mis videos y biblioteca
          </h2>
          <p className="text-sm text-slate-400 mt-2 max-w-xl leading-relaxed">
            Carga todos los videos de tu teléfono o carpetas completas y reprodúcelos con refracción Liquid Glass 360° en vertical u horizontal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenMedia}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#F4F6F9] text-[#050608] hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Añadir mis videos
          </button>
          <PWAInstallButton />
          <a
            href="/api/download-app"
            download="play-y-android-project.zip"
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-white/[0.06] text-slate-200 border border-white/12 hover:bg-white/[0.12] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar proyecto APK
          </a>
          <button
            type="button"
            onClick={onExportBackup}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-white/[0.06] text-slate-200 border border-white/12 hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar copia
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-white/[0.06] text-slate-200 border border-white/12 hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Importar copia
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportBackup(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Media Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 mt-8">
        {items.map((item) => {
          const isCurrent = item.id === activeMediaId;
          const savedTime = positions[item.id] || 0;
          const progressPct = item.duration > 0 ? Math.min(100, (savedTime / item.duration) * 100) : 0;

          return (
            <article
              key={item.id}
              className="group flex flex-col"
            >
              <button
                type="button"
                onClick={() => onSelectMedia(item.id, savedTime)}
                className={`relative aspect-video w-full rounded-2xl overflow-hidden bg-[#0E131D] text-left cursor-pointer border transition-colors ${
                  isCurrent ? 'border-sky-300/60' : 'border-white/10 group-hover:border-white/25'
                }`}
              >
                <img
                  src={item.posterUrl}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-xs text-white">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Play className="w-3.5 h-3.5 fill-white" />
                    {isCurrent ? 'En reproducción' : 'Reproducir'}
                  </span>
                  <span className="font-mono text-slate-200">{formatTime(item.duration)}</span>
                </div>
                {progressPct > 1 && (
                  <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/20">
                    <div
                      className="h-full bg-sky-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}
              </button>

              <div className="pt-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-white truncate">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {item.director} · {item.resolutionLabel} · {item.codecLabel}
                  </p>
                </div>
                {item.sourceKind !== 'showcase' && (
                  <button
                    type="button"
                    onClick={() => onRemoveCustomStream(item.id)}
                    aria-label={`Quitar ${item.title}`}
                    className="p-1.5 text-slate-500 hover:text-rose-300 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Bookmarks */}
      {bookmarks.length > 0 && (
        <div className="mt-12 pt-8 border-t border-white/10">
          <div className="flex items-center gap-2 mb-4">
            <BookmarkIcon className="w-4 h-4 text-sky-300" />
            <h3 className="font-display text-base font-semibold text-white">
              Marcadores guardados
            </h3>
          </div>
          <div className="divide-y divide-white/[0.08] border-y border-white/10">
            {bookmarks.map((b) => {
              const target = items.find((i) => i.id === b.mediaId);
              return (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-4 py-3"
                >
                  <button
                    type="button"
                    onClick={() => onSelectMedia(b.mediaId, b.time)}
                    className="flex-1 text-left hover:text-sky-200 transition-colors cursor-pointer"
                  >
                    <span className="text-sm text-white font-medium">{b.label}</span>
                    <span className="text-xs text-slate-400 ml-3">
                      {target?.title || b.mediaId} · <span className="font-mono">{formatTime(b.time)}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(b.id)}
                    aria-label="Eliminar marcador"
                    className="p-1.5 text-slate-500 hover:text-rose-300 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
