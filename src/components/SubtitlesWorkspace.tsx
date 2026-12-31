import React, { useState } from 'react';
import { Languages, Loader2, Play, Subtitles, Wand2 } from 'lucide-react';
import type { MediaItem, SubtitleCue } from '../types';

interface SubtitlesWorkspaceProps {
  media: MediaItem;
  cues: SubtitleCue[];
  currentTime: number;
  subtitlesEnabled: boolean;
  bilingualSubtitles: boolean;
  targetLang: string;
  onToggleSubtitles: () => void;
  onToggleBilingual: () => void;
  onTargetLangChange: (lang: string) => void;
  onSeekTo: (time: number) => void;
  onReplaceCues: (cues: SubtitleCue[], sourceLang: string, targetLang: string) => void;
  onNotify: (msg: string) => void;
}

const LANG_OPTIONS = [
  { code: 'en', label: 'Inglés (EN)' },
  { code: 'es', label: 'Español (ES)' },
  { code: 'fr', label: 'Francés (FR)' },
  { code: 'ja', label: 'Japonés (JA)' },
  { code: 'de', label: 'Alemán (DE)' },
  { code: 'pt', label: 'Portugués (PT)' },
  { code: 'it', label: 'Italiano (IT)' },
];

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const SubtitlesWorkspace: React.FC<SubtitlesWorkspaceProps> = ({
  media,
  cues,
  currentTime,
  subtitlesEnabled,
  bilingualSubtitles,
  targetLang,
  onToggleSubtitles,
  onToggleBilingual,
  onTargetLangChange,
  onSeekTo,
  onReplaceCues,
  onNotify,
}) => {
  const [sourceLang, setSourceLang] = useState('es');
  const [notes, setNotes] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGenerate = async () => {
    setErrorMsg('');
    setIsGenerating(true);
    try {
      const res = await fetch('/api/subtitles/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: media.title,
          description: media.description,
          duration: media.duration,
          sourceLang,
          targetLang,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudieron generar los subtítulos.');
        return;
      }
      if (Array.isArray(data.cues) && data.cues.length > 0) {
        onReplaceCues(data.cues, sourceLang, targetLang);
        onNotify(`${data.cues.length} subtítulos inteligentes generados`);
      }
    } catch {
      setErrorMsg('No se pudo conectar con el servidor de subtítulos.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleTranslate = async (newLang = targetLang) => {
    if (cues.length === 0) return;
    setErrorMsg('');
    setIsTranslating(true);
    onTargetLangChange(newLang);
    try {
      const res = await fetch('/api/subtitles/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cues: cues.map((c) => ({ id: c.id, original: c.original })),
          targetLang: newLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo completar la traducción simultánea.');
        return;
      }
      const map = new Map<string, string>();
      for (const item of data.translations || []) {
        map.set(String(item.id), String(item.translation));
      }
      const updated = cues.map((c) => ({
        ...c,
        translation: map.get(c.id) || c.translation,
      }));
      onReplaceCues(updated, sourceLang, newLang);
      onNotify(`Traducción simultánea actualizada a ${LANG_OPTIONS.find((l) => l.code === newLang)?.label || newLang}`);
    } catch {
      setErrorMsg('Error de red al traducir los subtítulos.');
    } finally {
      setIsTranslating(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/10">
        <div>
          <p className="text-xs text-slate-400 mb-2">
            {media.title} · {media.resolutionLabel}
          </p>
          <h2 className="font-display text-3xl font-semibold tracking-tight text-white">
            Subtítulos inteligentes y traducción simultánea
          </h2>
          <p className="text-sm text-slate-400 mt-2 max-w-2xl leading-relaxed">
            Genera pistas sincronizadas con contexto cinematográfico y traduce cada línea en tiempo real al idioma que elijas.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleSubtitles}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subtitlesEnabled
                ? 'bg-sky-300/15 text-sky-100 border-sky-300/40'
                : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
            }`}
          >
            <Subtitles className="w-3.5 h-3.5" />
            {subtitlesEnabled ? 'Subtítulos activos' : 'Subtítulos ocultos'}
          </button>

          <button
            type="button"
            onClick={onToggleBilingual}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              bilingualSubtitles
                ? 'bg-white/15 text-white border-white/25'
                : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
            }`}
          >
            <Languages className="w-3.5 h-3.5" />
            {bilingualSubtitles ? 'Modo bilingüe' : 'Solo idioma original'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8">
        {/* Generator Controls */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-white">
              Generar o retraducir pista
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs text-slate-400 mb-1.5">Idioma origen</span>
                <select
                  value={sourceLang}
                  onChange={(e) => setSourceLang(e.target.value)}
                  className="w-full rounded-xl bg-[#0C1018] border border-white/12 px-3 py-2 text-xs text-white focus:border-sky-300/60"
                >
                  {LANG_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-xs text-slate-400 mb-1.5">Idioma traducción</span>
                <select
                  value={targetLang}
                  onChange={(e) => onTargetLangChange(e.target.value)}
                  className="w-full rounded-xl bg-[#0C1018] border border-white/12 px-3 py-2 text-xs text-white focus:border-sky-300/60"
                >
                  {LANG_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="block text-xs text-slate-400 mb-1.5">
                Notas o guion de referencia (opcional)
              </span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                placeholder="Ej. Enfatiza el tono documental contemplativo, términos de astronomía y la refracción atmosférica..."
                className="w-full rounded-xl bg-[#0C1018] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 resize-none focus:border-sky-300/60"
              />
            </label>

            {errorMsg && (
              <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3.5 py-2.5">
                {errorMsg}
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating || isTranslating}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#F4F6F9] text-[#050608] hover:bg-white transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                {isGenerating ? 'Generando...' : 'Generar con IA'}
              </button>

              <button
                type="button"
                onClick={() => handleTranslate(targetLang)}
                disabled={isGenerating || isTranslating || cues.length === 0}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium bg-sky-300/15 text-sky-100 border border-sky-300/35 hover:bg-sky-300/25 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {isTranslating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Languages className="w-4 h-4" />}
                {isTranslating ? 'Traduciendo...' : 'Traducir ahora'}
              </button>
            </div>
          </div>
        </div>

        {/* Subtitle Timeline List */}
        <div className="lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-semibold text-white">
              Línea de tiempo sincronizada
            </h3>
            <span className="text-xs font-mono text-slate-400">
              {cues.length} segmentos
            </span>
          </div>

          <div className="divide-y divide-white/[0.08] border-y border-white/10">
            {cues.map((cue) => {
              const active = currentTime >= cue.start && currentTime <= cue.end;
              return (
                <button
                  key={cue.id}
                  type="button"
                  onClick={() => onSeekTo(cue.start)}
                  className={`w-full text-left py-4 px-3 flex items-start gap-4 transition-colors cursor-pointer ${
                    active ? 'bg-sky-300/[0.08]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-2 shrink-0 pt-0.5">
                    <Play className={`w-3 h-3 ${active ? 'text-sky-300 fill-sky-300' : 'text-slate-500'}`} />
                    <span className="font-mono text-xs text-slate-400">
                      {formatTime(cue.start)} – {formatTime(cue.end)}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className={`text-sm leading-snug ${active ? 'text-white font-medium' : 'text-slate-200'}`}>
                      {cue.original}
                    </p>
                    <p className="text-xs text-sky-200/80 leading-snug">
                      {cue.translation}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
