import React from 'react';
import { Grid3x3, Maximize2, RotateCcw, ScanEye, X } from 'lucide-react';
import type { OpticalSettings } from '../types';
import { DEFAULT_OPTICAL_SETTINGS } from '../lib/storage';

interface OpticalLabPanelProps {
  optics: OpticalSettings;
  onChange: (next: OpticalSettings) => void;
  onClose: () => void;
}

export const OpticalLabPanel: React.FC<OpticalLabPanelProps> = ({ optics, onChange, onClose }) => {
  const update = <K extends keyof OpticalSettings>(key: K, value: OpticalSettings[K]) => {
    onChange({ ...optics, [key]: value });
  };

  return (
    <aside
      aria-label="Ajustes ópticos Liquid Glass 360°"
      className="fixed right-5 top-20 z-40 w-[320px] max-w-[calc(100vw-2.5rem)] rounded-2xl bg-[#0A0E16]/90 backdrop-blur-xl border border-white/15 shadow-2xl p-5 text-[#F4F6F9]"
    >
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
        <div>
          <h3 className="font-display text-sm font-semibold tracking-tight text-white">
            Óptica Liquid Glass 360°
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Refracción UV real en los cuatro bordes
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ajustes ópticos"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Verification Toggles */}
      <div className="grid grid-cols-1 gap-2 mb-5">
        <button
          type="button"
          onClick={() => update('showCalibrationGrid', !optics.showCalibrationGrid)}
          className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer border ${
            optics.showCalibrationGrid
              ? 'bg-sky-300/15 text-sky-100 border-sky-300/40'
              : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
          }`}
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Grid3x3 className="w-3.5 h-3.5" />
            Cuadrícula de calibración
          </span>
          <span className="font-mono text-[11px]">
            {optics.showCalibrationGrid ? 'Activa' : 'Oculta'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => update('showLoupe', !optics.showLoupe)}
          className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer border ${
            optics.showLoupe
              ? 'bg-sky-300/15 text-sky-100 border-sky-300/40'
              : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
          }`}
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <ScanEye className="w-3.5 h-3.5" />
            Lente flotante arrastrable
          </span>
          <span className="font-mono text-[11px]">
            {optics.showLoupe ? 'Visible' : 'Oculto'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => update('enablePerimeterFrame', !optics.enablePerimeterFrame)}
          className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer border ${
            optics.enablePerimeterFrame
              ? 'bg-sky-300/15 text-sky-100 border-sky-300/40'
              : 'bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]'
          }`}
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Maximize2 className="w-3.5 h-3.5" />
            Bisel perimetral 360°
          </span>
          <span className="font-mono text-[11px]">
            {optics.enablePerimeterFrame ? 'Activo' : 'Inactivo'}
          </span>
        </button>
      </div>

      {/* Sliders */}
      <div className="space-y-4">
        <label className="block">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-300">Intensidad de refracción</span>
            <span className="font-mono text-sky-200">{optics.refractionStrength.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.2}
            max={2.2}
            step={0.05}
            value={optics.refractionStrength}
            onChange={(e) => update('refractionStrength', Number(e.target.value))}
            className="optical-slider w-full"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-300">Profundidad óptica del bisel</span>
            <span className="font-mono text-sky-200">{Math.round(optics.bevelDepth)} px</span>
          </div>
          <input
            type="range"
            min={18}
            max={96}
            step={2}
            value={optics.bevelDepth}
            onChange={(e) => update('bevelDepth', Number(e.target.value))}
            className="optical-slider w-full"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-300">Dispersión cromática</span>
            <span className="font-mono text-sky-200">{optics.chromaticDispersion.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1.8}
            step={0.05}
            value={optics.chromaticDispersion}
            onChange={(e) => update('chromaticDispersion', Number(e.target.value))}
            className="optical-slider w-full"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-300">Magnificación de lente</span>
            <span className="font-mono text-sky-200">{Math.round(optics.edgeMagnification * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.35}
            step={0.01}
            value={optics.edgeMagnification}
            onChange={(e) => update('edgeMagnification', Number(e.target.value))}
            className="optical-slider w-full"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-300">Ondulación orgánica</span>
            <span className="font-mono text-sky-200">{optics.rippleAmplitude.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1.5}
            step={0.05}
            value={optics.rippleAmplitude}
            onChange={(e) => update('rippleAmplitude', Number(e.target.value))}
            className="optical-slider w-full"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-300">Curvatura de esquinas</span>
            <span className="font-mono text-sky-200">{Math.round(optics.cornerRadius)} px</span>
          </div>
          <input
            type="range"
            min={12}
            max={48}
            step={1}
            value={optics.cornerRadius}
            onChange={(e) => update('cornerRadius', Number(e.target.value))}
            className="optical-slider w-full"
          />
        </label>
      </div>

      <button
        type="button"
        onClick={() => onChange({ ...DEFAULT_OPTICAL_SETTINGS })}
        className="mt-5 w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 transition-colors cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        Restaurar óptica predeterminada
      </button>
    </aside>
  );
};
