import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../lib/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-300/18 text-sky-100 border border-sky-300/40 hover:bg-sky-300/28 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5" />
        Instalar play y
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-white/[0.06] text-slate-200 border border-white/12 hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5" />
        Instalar en móvil
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Instalar play y"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0B0F17] border border-white/15 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-3">
                <img
                  src="/play-y-logo.png"
                  alt="Logo play y"
                  className="w-9 h-9 rounded-xl object-cover border border-white/15"
                />
                <h3 className="font-display text-lg font-semibold text-white">
                  Instalar play y
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <p className="mt-4 text-sm text-slate-300 leading-relaxed">
                1. Pulsa el botón <strong>Compartir</strong> en la barra de Safari.<br />
                2. Elige <strong>Añadir a pantalla de inicio</strong> para instalar <strong>play y</strong> con su logo oficial.
              </p>
            ) : (
              <p className="mt-4 text-sm text-slate-300 leading-relaxed">
                En Chrome para Android, abre el menú <strong>⋮</strong> y pulsa <strong>«Instalar aplicación»</strong> o <strong>«Añadir a pantalla de inicio»</strong> para usar <strong>play y</strong> en pantalla completa con su logo oficial.
              </p>
            )}

            <div className="mt-5 pt-4 border-t border-white/10 flex flex-col sm:flex-row gap-3">
              <a
                href="/api/download-app"
                download="play-y-android-project.zip"
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#F4F6F9] text-[#050608] hover:bg-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar proyecto APK (.zip)
              </a>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-300 bg-white/[0.06] hover:bg-white/[0.12] transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 px-3.5 py-2 rounded-xl bg-amber-500/90 text-[#050608] text-xs font-semibold shadow-lg">
      Modo sin conexión — usando recursos en caché
    </div>
  );
};
