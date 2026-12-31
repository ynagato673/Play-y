import React, { useState } from 'react';
import { Camera, Hand, Mic, MicOff, Plus, Trash2 } from 'lucide-react';
import type { CustomVoiceCommand, VoiceActionId } from '../types';

interface VoiceGesturesWorkspaceProps {
  commands: CustomVoiceCommand[];
  voiceSupported: boolean;
  isListening: boolean;
  voiceLang: 'es-ES' | 'en-US';
  lastTranscript: string;
  voiceStatus: string;
  arCameraActive: boolean;
  cameraGesturesEnabled: boolean;
  motionEnergy: number;
  lastGestureLabel: string;
  onVoiceLangChange: (lang: 'es-ES' | 'en-US') => void;
  onToggleListening: () => void;
  onTriggerAction: (action: VoiceActionId, phrase: string) => void;
  onAddCommand: (cmd: Omit<CustomVoiceCommand, 'id'>) => void;
  onDeleteCommand: (id: string) => void;
  onToggleArCamera: () => void;
  onToggleCameraGestures: () => void;
}

const ACTION_LABELS: Record<VoiceActionId, string> = {
  play: 'Reproducir',
  pause: 'Pausar',
  'toggle-play': 'Reproducir / Pausar',
  'seek-forward': 'Adelantar 10 s',
  'seek-back': 'Retroceder 10 s',
  mute: 'Silenciar',
  unmute: 'Activar sonido',
  'next-media': 'Siguiente medio',
  'prev-media': 'Medio anterior',
  'toggle-ar': 'Alternar modo AR',
  'toggle-subtitles': 'Alternar subtítulos',
  'toggle-grid': 'Cuadrícula óptica',
  'toggle-loupe': 'Lente flotante',
  'refraction-up': 'Aumentar refracción',
  'refraction-down': 'Reducir refracción',
  fullscreen: 'Pantalla completa',
};

export const VoiceGesturesWorkspace: React.FC<VoiceGesturesWorkspaceProps> = ({
  commands,
  voiceSupported,
  isListening,
  voiceLang,
  lastTranscript,
  voiceStatus,
  arCameraActive,
  cameraGesturesEnabled,
  motionEnergy,
  lastGestureLabel,
  onVoiceLangChange,
  onToggleListening,
  onTriggerAction,
  onAddCommand,
  onDeleteCommand,
  onToggleArCamera,
  onToggleCameraGestures,
}) => {
  const [phrase, setPhrase] = useState('');
  const [cmdLang, setCmdLang] = useState<'es' | 'en'>('es');
  const [action, setAction] = useState<VoiceActionId>('toggle-play');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = phrase.trim();
    if (!clean) return;
    onAddCommand({ phrase: clean, lang: cmdLang, action });
    setPhrase('');
  };

  return (
    <section className="max-w-6xl mx-auto px-6 py-10">
      <div className="pb-8 border-b border-white/10">
        <p className="text-xs text-slate-400 mb-2">Interacción espacial</p>
        <h2 className="font-display text-3xl font-semibold tracking-tight text-white">
          Gestos en el aire, modo AR y comandos de voz
        </h2>
        <p className="text-sm text-slate-400 mt-2 max-w-2xl leading-relaxed">
          Controla la reproducción y la óptica Liquid Glass mediante movimientos con la mano, cámara en vivo o frases personalizadas en español e inglés.
        </p>
      </div>

      {/* AR & Air Gestures Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
        <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 text-white mb-2">
              <Camera className="w-4 h-4 text-sky-300" />
              <h3 className="font-display text-base font-semibold">
                Realidad aumentada con cámara en vivo
              </h3>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Usa tu cámara como fondo real para que los paneles flotantes Liquid Glass curven, compriman y refracten tu entorno físico en los cuatro bordes. El procesamiento ocurre únicamente en tu dispositivo.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleArCamera}
            className={`self-start px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              arCameraActive
                ? 'bg-sky-300/20 text-sky-100 border border-sky-300/45'
                : 'bg-[#F4F6F9] text-[#050608] hover:bg-white'
            }`}
          >
            {arCameraActive ? 'Desactivar cámara AR' : 'Activar cámara AR'}
          </button>
        </div>

        <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2 text-white">
                <Hand className="w-4 h-4 text-sky-300" />
                <h3 className="font-display text-base font-semibold">
                  Detección óptica de gestos en el aire
                </h3>
              </div>
              {cameraGesturesEnabled && (
                <span className="font-mono text-xs text-sky-200">
                  {Math.round(motionEnergy * 100)}%
                </span>
              )}
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Desliza la mano a la izquierda o derecha frente a la cámara para retroceder o avanzar 10 segundos, o eleva la mano para reproducir o pausar. También puedes deslizar directamente sobre el reproductor.
            </p>
            {lastGestureLabel && (
              <p className="text-xs text-sky-200 mt-3">{lastGestureLabel}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleCameraGestures}
            className={`self-start px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              cameraGesturesEnabled
                ? 'bg-sky-300/20 text-sky-100 border border-sky-300/45'
                : 'bg-white/10 text-white border border-white/15 hover:bg-white/15'
            }`}
          >
            {cameraGesturesEnabled ? 'Detener gestos por cámara' : 'Activar gestos por cámara'}
          </button>
        </div>
      </div>

      {/* Voice Commands Studio */}
      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-white">
              Reconocimiento de voz bilingüe
            </h3>

            <div className="flex items-center gap-2 p-1 bg-white/[0.05] rounded-xl w-fit">
              <button
                type="button"
                onClick={() => onVoiceLangChange('es-ES')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  voiceLang === 'es-ES' ? 'bg-white text-[#050608]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Español
              </button>
              <button
                type="button"
                onClick={() => onVoiceLangChange('en-US')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  voiceLang === 'en-US' ? 'bg-white text-[#050608]' : 'text-slate-300 hover:text-white'
                }`}
              >
                English
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleListening}
              disabled={!voiceSupported}
              className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                isListening
                  ? 'bg-sky-300/20 text-sky-100 border border-sky-300/45'
                  : 'bg-[#F4F6F9] text-[#050608] hover:bg-white'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {isListening ? 'Detener escucha de voz' : 'Iniciar escucha de voz'}
            </button>

            <div className="text-xs text-slate-400 space-y-1">
              <p>{voiceSupported ? voiceStatus || 'Listo para escuchar frases en español o inglés.' : 'Reconocimiento de voz no disponible en este navegador; usa los botones de prueba.'}</p>
              {lastTranscript && (
                <p className="text-sky-200 font-mono">“{lastTranscript}”</p>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="rounded-2xl bg-white/[0.03] border border-white/10 p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-white">
              Añadir comando personalizado
            </h3>

            <label className="block">
              <span className="block text-xs text-slate-400 mb-1.5">Frase hablada</span>
              <input
                type="text"
                value={phrase}
                onChange={(e) => setPhrase(e.target.value)}
                placeholder="Ej. activar cine o enhance lens"
                className="w-full rounded-xl bg-[#0C1018] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-300/60"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs text-slate-400 mb-1.5">Idioma</span>
                <select
                  value={cmdLang}
                  onChange={(e) => setCmdLang(e.target.value as 'es' | 'en')}
                  className="w-full rounded-xl bg-[#0C1018] border border-white/12 px-3 py-2 text-xs text-white"
                >
                  <option value="es">Español</option>
                  <option value="en">English</option>
                </select>
              </label>

              <label className="block">
                <span className="block text-xs text-slate-400 mb-1.5">Acción</span>
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value as VoiceActionId)}
                  className="w-full rounded-xl bg-[#0C1018] border border-white/12 px-3 py-2 text-xs text-white"
                >
                  {Object.entries(ACTION_LABELS).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium bg-white/10 text-white border border-white/15 hover:bg-white/15 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Guardar comando local
            </button>
          </form>
        </div>

        <div className="lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-semibold text-white">
              Diccionario activo ({commands.length})
            </h3>
            <span className="text-xs text-slate-400">
              Español · English
            </span>
          </div>

          <div className="divide-y divide-white/[0.08] border-y border-white/10">
            {commands.map((cmd) => (
              <div
                key={cmd.id}
                className="flex items-center justify-between gap-4 py-3 px-2 hover:bg-white/[0.02] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm text-white">
                    <span className="font-medium truncate">“{cmd.phrase}”</span>
                    <span className="text-xs text-slate-500">·</span>
                    <span className="text-xs text-slate-400 uppercase">{cmd.lang}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {ACTION_LABELS[cmd.action]}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onTriggerAction(cmd.action, cmd.phrase)}
                    className="px-3 py-1.5 rounded-lg text-xs text-sky-100 bg-sky-300/10 hover:bg-sky-300/20 border border-sky-300/25 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Probar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCommand(cmd.id)}
                    aria-label={`Eliminar comando ${cmd.phrase}`}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-400/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
