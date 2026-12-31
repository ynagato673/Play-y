import React, { useEffect, useRef, useState } from 'react';
import type { GlassRectUniform, MediaItem, OpticalSettings } from '../types';

interface LiquidGlassViewportProps {
  media: MediaItem;
  isPlaying: boolean;
  currentTime: number;
  optics: OpticalSettings;
  glassRectsRef: React.MutableRefObject<GlassRectUniform[]>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  videoElement: HTMLVideoElement | null;
  useVideoTexture: boolean;
  arCameraActive: boolean;
  arStream: MediaStream | null;
  onVideoTextureBlocked?: () => void;
  className?: string;
}

const VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Optimized high-speed GLSL shader: 360° Liquid Glass Edge Refraction
// Precomputes u_coverScale on CPU and uses crisp 3-channel Snell chromatic refraction (3× faster on mobile GPUs).
const FRAGMENT_SHADER = `
precision mediump float;

varying vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2 u_resolution;
uniform vec2 u_coverScale;
uniform float u_time;
uniform float u_mediaTime;
uniform int u_showGrid;
uniform int u_isCamera;
uniform int u_useVideo;
uniform int u_motionPreset;
uniform vec2 u_pointer;

uniform float u_refractionStrength;
uniform float u_bevelDepth;
uniform float u_dispersion;
uniform float u_rippleAmp;
uniform float u_cornerRadius;
uniform float u_edgeMag;
uniform int u_enableFrame;

uniform int u_rectCount;
uniform vec4 u_rects[4];
uniform float u_radii[4];
uniform float u_strengths[4];
uniform float u_isLoupe[4];

float sdRoundedBox(vec2 p, vec2 b, float r) {
  float rr = min(r, min(b.x, b.y) - 0.5);
  vec2 q = abs(p) - b + vec2(rr);
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - rr;
}

vec2 sdNormal(vec2 p, vec2 b, float r) {
  float eps = 1.35;
  float dx = sdRoundedBox(p + vec2(eps, 0.0), b, r) - sdRoundedBox(p - vec2(eps, 0.0), b, r);
  float dy = sdRoundedBox(p + vec2(0.0, eps), b, r) - sdRoundedBox(p - vec2(0.0, eps), b, r);
  vec2 g = vec2(dx, dy);
  float l = length(g);
  return l > 0.0001 ? g / l : vec2(0.0, 1.0);
}

vec2 coverUV(vec2 fragUV) {
  vec2 uv = vec2(fragUV.x, 1.0 - fragUV.y);
  if (u_isCamera == 1) {
    uv.x = 1.0 - uv.x;
  }

  vec2 mapped = (uv - 0.5) * u_coverScale + 0.5;

  if (u_useVideo == 0 && u_isCamera == 0) {
    float mt = u_mediaTime * 0.14;
    float zoom = 1.08 + 0.03 * sin(mt * 0.7);
    vec2 drift = vec2(0.0);
    if (u_motionPreset == 0) {
      drift = vec2(sin(mt * 0.9) * 0.026, cos(mt * 0.55) * 0.011);
    } else if (u_motionPreset == 1) {
      drift = vec2(cos(mt * 0.6) * 0.017, sin(mt * 0.85) * 0.02);
    } else if (u_motionPreset == 2) {
      drift = vec2(sin(mt * 0.75) * 0.028, sin(mt * 0.4) * 0.009);
    } else if (u_motionPreset == 3) {
      drift = vec2(sin(mt * 0.8) * 0.02, cos(mt * 0.9) * 0.016);
    } else {
      drift = vec2(cos(mt * 0.7) * 0.022, sin(mt * 0.6) * 0.012);
    }
    mapped = (mapped - 0.5) / zoom + 0.5 + drift + u_pointer * vec2(0.012, -0.008);
  } else {
    mapped = (mapped - 0.5) / 1.03 + 0.5 + u_pointer * vec2(0.006, -0.004);
  }

  return clamp(mapped, 0.002, 0.998);
}

vec3 applySceneGrid(vec3 color, vec2 uv) {
  if (u_showGrid == 0) return color;
  vec2 px = uv * u_resolution;
  vec2 minorCell = abs(fract(px / 32.0 - 0.5) - 0.5) * 32.0;
  vec2 majorCell = abs(fract(px / 128.0 - 0.5) - 0.5) * 128.0;

  float minorLine = 1.0 - smoothstep(0.0, 1.4, min(minorCell.x, minorCell.y));
  float majorLine = 1.0 - smoothstep(0.0, 2.0, min(majorCell.x, majorCell.y));
  float diagA = 1.0 - smoothstep(0.0, 1.5, abs(fract((px.x + px.y) / 180.0 - 0.5) - 0.5) * 180.0);

  vec3 gridCol = mix(color, vec3(0.55, 0.86, 1.0), minorLine * 0.34);
  gridCol = mix(gridCol, vec3(0.95, 0.98, 1.0), majorLine * 0.62);
  gridCol = mix(gridCol, vec3(0.98, 0.82, 0.45), diagA * 0.25);
  return gridCol;
}

vec3 sampleScene(vec2 uv) {
  vec3 tex = texture2D(u_tex, clamp(uv, 0.001, 0.999)).rgb;
  return applySceneGrid(tex, uv);
}

vec3 evaluateLiquidGlass(
  vec2 fragPx,
  vec2 baseUV,
  vec2 centerPx,
  vec2 halfSizePx,
  float radiusPx,
  float bevelPx,
  float strengthMul,
  bool isLoupe,
  bool isOuterFrame
) {
  vec2 p = fragPx - centerPx;
  float d = sdRoundedBox(p, halfSizePx, radiusPx);
  float depth = -d;

  float effBevel = max(14.0, bevelPx);
  float t = clamp(depth / effBevel, 0.0, 1.0);

  vec2 n = sdNormal(p, halfSizePx, radiusPx);
  vec2 tangent = vec2(-n.y, n.x);

  float edgeMask = 1.0 - t;
  float slope = pow(edgeMask, 1.65);
  float lensProfile = sqrt(max(0.0, 1.0 - edgeMask * edgeMask));
  float rimHighlight = exp(-depth * 0.22);

  float along = dot(p, tangent);
  float waveA = sin(along * 0.028 + u_time * 1.15);
  float waveB = sin(along * 0.067 - u_time * 0.82 + 1.4);
  float ripple = (waveA * 0.65 + waveB * 0.35) * u_rippleAmp;

  float pullAmp = u_refractionStrength * strengthMul * effBevel * 0.72;
  vec2 edgeDisplacementPx = -n * slope * pullAmp;
  float curlBand = sin(edgeMask * 3.14159265) * slope;
  vec2 rippleDisplacementPx = (n * ripple * 4.2 + tangent * waveA * u_rippleAmp * 2.4) * curlBand;

  float magFactor = isLoupe ? (u_edgeMag * 2.1 + 0.08 * (1.0 - edgeMask * 0.35)) : (u_edgeMag * 0.55 * (0.4 + 0.6 * slope));
  vec2 magDisplacementPx = isOuterFrame ? vec2(0.0) : (-p * magFactor);

  vec2 totalDispPx = edgeDisplacementPx + rippleDisplacementPx + magDisplacementPx;
  vec2 dispUV = (vec2(totalDispPx.x, -totalDispPx.y) / u_resolution) * u_coverScale;
  if (u_isCamera == 1) {
    dispUV.x = -dispUV.x;
  }

  float dispSpread = u_dispersion * slope * (isLoupe ? 0.22 : 0.16);
  vec3 col;
  col.r = sampleScene(baseUV + dispUV * (1.0 + dispSpread)).r;
  col.g = sampleScene(baseUV + dispUV).g;
  col.b = sampleScene(baseUV + dispUV * (1.0 - dispSpread)).b;

  vec3 n3 = normalize(vec3(n * slope * 1.45, max(0.18, lensProfile)));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  float fresnel = pow(1.0 - clamp(dot(n3, viewDir), 0.0, 1.0), 2.8);

  vec3 lightDir1 = normalize(vec3(-0.55 + u_pointer.x * 0.32 + sin(u_time * 0.45) * 0.14, 0.68 - u_pointer.y * 0.22, 0.72));
  vec3 half1 = normalize(lightDir1 + viewDir);
  float spec1 = pow(max(dot(n3, half1), 0.0), 40.0);

  float sceneLum = dot(col, vec3(0.299, 0.587, 0.114));
  float innerGlow = pow(edgeMask, 2.2) * (0.08 + sceneLum * 0.15);

  if (!isLoupe && !isOuterFrame) {
    float interiorMix = smoothstep(0.0, 0.65, t) * 0.30 + 0.04;
    col = mix(col, vec3(0.035, 0.052, 0.078), interiorMix);
  } else if (isLoupe) {
    col = (col - 0.5) * 1.06 + 0.5 + vec3(0.01, 0.02, 0.03);
  }

  vec3 fresnelTint = mix(vec3(0.84, 0.94, 1.0), vec3(0.68, 0.88, 1.0), slope);
  col += fresnelTint * fresnel * (isLoupe ? 0.34 : 0.26);
  col += vec3(0.95, 0.98, 1.0) * (spec1 * 0.55) * (0.35 + slope * 0.95);
  col += vec3(0.62, 0.86, 1.0) * innerGlow * (isOuterFrame ? 0.42 : 0.55);
  col += vec3(0.92, 0.97, 1.0) * rimHighlight * (isOuterFrame ? 0.28 : 0.42);
  col += vec3(0.42, 0.78, 1.0) * smoothstep(2.2, 0.0, abs(depth - 2.4)) * 0.22;

  return col;
}

void main() {
  vec2 fragPx = v_uv * u_resolution;
  vec2 baseUV = coverUV(v_uv);
  vec3 color = sampleScene(baseUV);

  if (u_enableFrame == 1) {
    vec2 frameCenter = u_resolution * 0.5;
    vec2 frameHalf = u_resolution * 0.5;
    float dFrame = sdRoundedBox(fragPx - frameCenter, frameHalf, u_cornerRadius);
    float depthFrame = -dFrame;
    float frameBevel = max(24.0, u_bevelDepth * 1.15);

    if (depthFrame >= 0.0 && depthFrame < frameBevel) {
      vec3 frameCol = evaluateLiquidGlass(
        fragPx, baseUV, frameCenter, frameHalf, u_cornerRadius, frameBevel, 1.05, false, true
      );
      float mask = 1.0 - smoothstep(frameBevel * 0.82, frameBevel, depthFrame);
      color = mix(color, frameCol, mask);
    }
  }

  for (int i = 0; i < 4; i++) {
    if (i >= u_rectCount) break;
    vec4 rect = u_rects[i];
    vec2 centerPx = rect.xy;
    vec2 halfSizePx = rect.zw;
    if (halfSizePx.x < 4.0 || halfSizePx.y < 4.0) continue;

    float radiusPx = u_radii[i];
    float d = sdRoundedBox(fragPx - centerPx, halfSizePx, radiusPx);

    if (d > 0.0 && d < 26.0) {
      color *= (1.0 - exp(-d * 0.15) * 0.32);
    }

    float insideAlpha = 1.0 - smoothstep(-1.2, 1.2, d);
    if (insideAlpha > 0.001) {
      bool isLoupe = u_isLoupe[i] > 0.5;
      float panelBevel = isLoupe
        ? min(u_bevelDepth * 1.05, min(halfSizePx.x, halfSizePx.y) * 0.78)
        : min(u_bevelDepth * 0.88, min(halfSizePx.x, halfSizePx.y) * 0.68);

      vec3 glassCol = evaluateLiquidGlass(
        fragPx, baseUV, centerPx, halfSizePx, radiusPx, panelBevel, u_strengths[i], isLoupe, false
      );
      color = mix(color, glassCol, insideAlpha);
    }
  }

  gl_FragColor = vec4(color, 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

const MOTION_PRESET_MAP: Record<MediaItem['motionPreset'], number> = {
  'orbit-pan': 0,
  'atrium-rise': 1,
  'ridge-sweep': 2,
  'caustic-drift': 3,
  'alpine-glide': 4,
};

export const LiquidGlassViewport: React.FC<LiquidGlassViewportProps> = ({
  media,
  isPlaying,
  currentTime,
  optics,
  glassRectsRef,
  pointerRef,
  videoElement,
  useVideoTexture,
  arCameraActive,
  arStream,
  onVideoTextureBlocked,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const stateRef = useRef({
    media,
    isPlaying,
    currentTime,
    optics,
    videoElement,
    useVideoTexture,
    arCameraActive,
    onVideoTextureBlocked,
  });
  stateRef.current = {
    media,
    isPlaying,
    currentTime,
    optics,
    videoElement,
    useVideoTexture,
    arCameraActive,
    onVideoTextureBlocked,
  };

  useEffect(() => {
    const camEl = cameraVideoRef.current;
    if (!camEl) return;
    if (arCameraActive && arStream) {
      camEl.srcObject = arStream;
      void camEl.play().catch(() => {});
    } else {
      camEl.srcObject = null;
    }
  }, [arCameraActive, arStream]);

  const imageRef = useRef<{ url: string; img: HTMLImageElement; ready: boolean } | null>(null);
  useEffect(() => {
    if (imageRef.current?.url === media.posterUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const entry = { url: media.posterUrl, img, ready: false };
    imageRef.current = entry;
    img.onload = () => {
      entry.ready = true;
    };
    img.src = media.posterUrl;
  }, [media.posterUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    });

    if (!gl) {
      setWebglError('WebGL no está disponible en este dispositivo.');
      return;
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Reiniciando motor óptico...');
    };
    const handleContextRestored = () => setWebglError(null);
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setWebglError('Error al compilar el shader Liquid Glass.');
      return;
    }

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(program));
      setWebglError('Error al inicializar el motor óptico.');
      return;
    }

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([8, 10, 16, 255]));

    const locs = {
      tex: gl.getUniformLocation(program, 'u_tex'),
      resolution: gl.getUniformLocation(program, 'u_resolution'),
      coverScale: gl.getUniformLocation(program, 'u_coverScale'),
      time: gl.getUniformLocation(program, 'u_time'),
      mediaTime: gl.getUniformLocation(program, 'u_mediaTime'),
      showGrid: gl.getUniformLocation(program, 'u_showGrid'),
      isCamera: gl.getUniformLocation(program, 'u_isCamera'),
      useVideo: gl.getUniformLocation(program, 'u_useVideo'),
      motionPreset: gl.getUniformLocation(program, 'u_motionPreset'),
      pointer: gl.getUniformLocation(program, 'u_pointer'),
      refractionStrength: gl.getUniformLocation(program, 'u_refractionStrength'),
      bevelDepth: gl.getUniformLocation(program, 'u_bevelDepth'),
      dispersion: gl.getUniformLocation(program, 'u_dispersion'),
      rippleAmp: gl.getUniformLocation(program, 'u_rippleAmp'),
      cornerRadius: gl.getUniformLocation(program, 'u_cornerRadius'),
      edgeMag: gl.getUniformLocation(program, 'u_edgeMag'),
      enableFrame: gl.getUniformLocation(program, 'u_enableFrame'),
      rectCount: gl.getUniformLocation(program, 'u_rectCount'),
      rects: gl.getUniformLocation(program, 'u_rects'),
      radii: gl.getUniformLocation(program, 'u_radii'),
      strengths: gl.getUniformLocation(program, 'u_strengths'),
      isLoupe: gl.getUniformLocation(program, 'u_isLoupe'),
    };

    const isTouchMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || /android|iphone|ipad/i.test(navigator.userAgent));
    const maxDpr = isTouchMobile ? 1.25 : 1.75;

    let rafId = 0;
    let isHidden = document.hidden;
    let lastUploadedUrl = '';
    let lastVideoTime = -1;
    let lastVideoSrc = '';
    let blockedNotified = false;
    let texWidth = 1920;
    let texHeight = 1080;
    const startTime = performance.now();

    const rectsData = new Float32Array(16);
    const radiiData = new Float32Array(4);
    const strengthsData = new Float32Array(4);
    const isLoupeData = new Float32Array(4);

    const onVisibility = () => {
      isHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibility);

    const render = () => {
      rafId = requestAnimationFrame(render);
      if (isHidden) return;

      const s = stateRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) return;
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      gl.viewport(0, 0, targetW, targetH);

      let cameraReady = false;
      let videoReady = false;

      if (s.arCameraActive && cameraVideoRef.current && cameraVideoRef.current.readyState >= 2) {
        try {
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cameraVideoRef.current);
          texWidth = cameraVideoRef.current.videoWidth || 1280;
          texHeight = cameraVideoRef.current.videoHeight || 720;
          cameraReady = true;
          lastUploadedUrl = '__camera__';
        } catch {
          cameraReady = false;
        }
      } else if (s.useVideoTexture && s.videoElement && s.videoElement.readyState >= 2) {
        const vSrc = s.videoElement.currentSrc || s.videoElement.src;
        if (vSrc !== lastVideoSrc) {
          lastVideoSrc = vSrc;
          lastVideoTime = -1;
          blockedNotified = false;
        }
        try {
          // Only upload new GPU texture frame when video actually advanced (saves huge mobile GPU/battery!)
          if (s.videoElement.currentTime !== lastVideoTime || lastUploadedUrl !== '__video__') {
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s.videoElement);
            lastVideoTime = s.videoElement.currentTime;
            lastUploadedUrl = '__video__';
          }
          texWidth = s.videoElement.videoWidth || 1920;
          texHeight = s.videoElement.videoHeight || 1080;
          videoReady = true;
        } catch {
          videoReady = false;
          if (!blockedNotified) {
            blockedNotified = true;
            s.onVideoTextureBlocked?.();
          }
        }
      } else if (imageRef.current?.ready && lastUploadedUrl !== imageRef.current.url) {
        try {
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imageRef.current.img);
          texWidth = imageRef.current.img.naturalWidth || 1920;
          texHeight = imageRef.current.img.naturalHeight || 1080;
          lastUploadedUrl = imageRef.current.url;
        } catch {
          // ignore
        }
      }

      // Precompute cover scale once per frame on CPU
      const canvasAspect = targetW / Math.max(targetH, 1);
      const texAspect = texWidth / Math.max(texHeight, 1);
      const scaleX = canvasAspect > texAspect ? 1 : canvasAspect / texAspect;
      const scaleY = canvasAspect > texAspect ? texAspect / canvasAspect : 1;

      const elapsed = (performance.now() - startTime) * 0.001;

      gl.uniform1i(locs.tex, 0);
      gl.uniform2f(locs.resolution, targetW, targetH);
      gl.uniform2f(locs.coverScale, scaleX, scaleY);
      gl.uniform1f(locs.time, elapsed);
      gl.uniform1f(locs.mediaTime, s.currentTime);
      gl.uniform1i(locs.showGrid, s.optics.showCalibrationGrid ? 1 : 0);
      gl.uniform1i(locs.isCamera, cameraReady ? 1 : 0);
      gl.uniform1i(locs.useVideo, videoReady ? 1 : 0);
      gl.uniform1i(locs.motionPreset, MOTION_PRESET_MAP[s.media.motionPreset] ?? 0);
      gl.uniform2f(locs.pointer, pointerRef.current.x, pointerRef.current.y);

      gl.uniform1f(locs.refractionStrength, s.optics.refractionStrength);
      gl.uniform1f(locs.bevelDepth, s.optics.bevelDepth * dpr);
      gl.uniform1f(locs.dispersion, s.optics.chromaticDispersion);
      gl.uniform1f(locs.rippleAmp, s.optics.rippleAmplitude);
      gl.uniform1f(locs.cornerRadius, s.optics.cornerRadius * dpr);
      gl.uniform1f(locs.edgeMag, s.optics.edgeMagnification);
      gl.uniform1i(locs.enableFrame, s.optics.enablePerimeterFrame ? 1 : 0);

      const rects = glassRectsRef.current;
      const count = Math.min(4, rects.length);
      rectsData.fill(0);
      radiiData.fill(0);
      strengthsData.fill(1);
      isLoupeData.fill(0);

      for (let i = 0; i < count; i++) {
        const g = rects[i];
        const halfW = g.width * 0.5 * dpr;
        const halfH = g.height * 0.5 * dpr;
        rectsData[i * 4 + 0] = (g.x + g.width * 0.5) * dpr;
        rectsData[i * 4 + 1] = targetH - (g.y + g.height * 0.5) * dpr;
        rectsData[i * 4 + 2] = halfW;
        rectsData[i * 4 + 3] = halfH;
        radiiData[i] = g.radius * dpr;
        strengthsData[i] = g.strength ?? 1.0;
        isLoupeData[i] = g.isLoupe ? 1.0 : 0.0;
      }

      gl.uniform1i(locs.rectCount, count);
      gl.uniform4fv(locs.rects, rectsData);
      gl.uniform1fv(locs.radii, radiiData);
      gl.uniform1fv(locs.strengths, strengthsData);
      gl.uniform1fv(locs.isLoupe, isLoupeData);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [glassRectsRef, pointerRef]);

  return (
    <div className={`relative w-full h-full overflow-hidden ${className}`}>
      <video ref={cameraVideoRef} muted playsInline className="hidden" aria-hidden="true" />
      {webglError && (
        <img
          src={media.posterUrl}
          alt={media.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block"
        aria-label={`Escena óptica con refracción Liquid Glass 360° para ${media.title}`}
      />
      {webglError && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/80 text-sky-100 text-xs px-4 py-2 rounded-lg border border-white/15">
          {webglError}
        </div>
      )}
    </div>
  );
};
