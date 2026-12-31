import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const LANGUAGE_LABELS: Record<string, string> = {
  es: 'Spanish (Español)',
  en: 'English',
  fr: 'French (Français)',
  ja: 'Japanese (日本語)',
  de: 'German (Deutsch)',
  pt: 'Portuguese (Português)',
  it: 'Italian (Italiano)',
};

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getLanguageName(code: string): string {
  return LANGUAGE_LABELS[code] || code;
}

function extractApiError(err: unknown): { status: number; message: string; code: string } {
  const e = err as { status?: number; message?: string; code?: string };
  const rawMessage = e?.message || 'Error inesperado al contactar con el servicio de IA.';
  const status = typeof e?.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500;
  if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      code: 'API_KEY_ERROR',
      message: 'Verifica tu clave de API en el panel Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: 'Se alcanzó el límite temporal de solicitudes de IA. Intenta de nuevo en unos segundos.',
    };
  }
  return { status, code: e?.code || 'UPSTREAM_ERROR', message: rawMessage };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const hasKey = Boolean(getGeminiClient());
    res.json({ ok: true, aiConfigured: hasKey });
  });

  app.get('/api/download-app', (_req: Request, res: Response) => {
    const zipPath = path.join(os.tmpdir(), `play-y-android-project-${Date.now()}.zip`);
    const rootDir = __dirname;

    const pyScript = [
      'import os, sys, zipfile',
      'root, out_path = sys.argv[1], sys.argv[2]',
      'allowed_dirs = ("src", "dist", "public", "android-icons")',
      'allowed_files = ("index.html", "package.json", "tsconfig.json", "vite.config.ts", "server.ts", "metadata.json", "capacitor.config.json", "compilar-apk.sh", "COMPILAR_APK.bat", ".env.example", ".gitignore")',
      'with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED) as zf:',
      '    for fname in allowed_files:',
      '        fp = os.path.join(root, fname)',
      '        if os.path.isfile(fp):',
      '            zf.write(fp, fname)',
      '    for dname in allowed_dirs:',
      '        dp = os.path.join(root, dname)',
      '        if not os.path.isdir(dp):',
      '            continue',
      '        for cur, dirs, files in os.walk(dp):',
      '            dirs[:] = [d for d in dirs if d not in ("node_modules", ".git")]',
      '            for fn in files:',
      '                if fn.startswith(".env") and fn != ".env.example":',
      '                    continue',
      '                fp = os.path.join(cur, fn)',
      '                rel = os.path.relpath(fp, root)',
      '                zf.write(fp, rel)',
      '    readme = "play y — Proyecto Android (Capacitor) y PWA\\n\\nOPCIÓN 1 — Instalar directo en tu móvil (sin PC):\\nAbre la app en Chrome para Android -> menú ⋮ -> Instalar aplicación.\\nSe instalará en pantalla completa con el nombre \\"play y\\" y tu logo oficial.\\n\\nOPCIÓN 2 — Generar archivo play-y.apk:\\nNecesitas Node.js + Java 17 + Android Studio (SDK de Android).\\n- En Windows: haz doble clic en COMPILAR_APK.bat\\n- En macOS/Linux: ejecuta bash compilar-apk.sh\\nEl archivo final aparecerá como play-y.apk listo para instalar.\\n"',
      '    zf.writestr("LEEME_APK.txt", readme)',
    ].join('\n');

    const child = spawn('python3', ['-c', pyScript, rootDir, zipPath], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });

    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });

    child.on('error', () => {
      res.status(500).json({ error: 'No se pudo generar el paquete descargable en el servidor.' });
    });

    child.on('close', (code) => {
      if (code !== 0 || !fs.existsSync(zipPath)) {
        console.error('Zip generation failed:', stderr);
        res.status(500).json({ error: 'Error al empaquetar la aplicación.' });
        return;
      }

      const cleanup = () => {
        fs.unlink(zipPath, () => {});
      };

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="play-y-android-project.zip"');
      res.sendFile(zipPath, (err) => {
        cleanup();
        if (err && !res.headersSent) {
          res.status(500).json({ error: 'Error al enviar el archivo descargable.' });
        }
      });
    });
  });

  app.post('/api/subtitles/generate', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'AI_UNAVAILABLE',
        error: 'El servicio de subtítulos IA no está configurado. Verifica tu clave en Settings > Secrets.',
      });
      return;
    }

    const {
      title,
      description,
      duration = 90,
      sourceLang = 'es',
      targetLang = 'en',
      notes = '',
    } = req.body as {
      title?: string;
      description?: string;
      duration?: number;
      sourceLang?: string;
      targetLang?: string;
      notes?: string;
    };

    const safeTitle = String(title || 'Obra audiovisual').slice(0, 140);
    const safeDesc = String(description || '').slice(0, 400);
    const safeNotes = String(notes || '').slice(0, 1500);
    const safeDuration = Math.max(20, Math.min(Number(duration) || 90, 7200));
    const cueCount = Math.max(5, Math.min(10, Math.round(safeDuration / 10)));

    try {
      const prompt = [
        `Generate ${cueCount} cinematic, poetic, natural-sounding timestamped subtitle cues for a video titled "${safeTitle}".`,
        safeDesc ? `Context: ${safeDesc}` : '',
        safeNotes ? `User script/topic notes: ${safeNotes}` : '',
        `Total video duration: ${safeDuration} seconds. Spread cues cleanly from 0s to ${safeDuration - 2}s without overlapping timestamps.`,
        `Write "original" in ${getLanguageName(sourceLang)} and "translation" as an accurate simultaneous translation in ${getLanguageName(targetLang)}.`,
        'Keep each subtitle line concise (max 14 words) and readable on screen.',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are an expert cinema subtitler and simultaneous translator. Return strictly valid JSON matching the schema.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              cues: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    start: { type: 'number', description: 'Start time in seconds' },
                    end: { type: 'number', description: 'End time in seconds' },
                    original: { type: 'string', description: 'Subtitle line in source language' },
                    translation: { type: 'string', description: 'Simultaneous translation in target language' },
                  },
                  required: ['start', 'end', 'original', 'translation'],
                },
              },
            },
            required: ['cues'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ code: 'EMPTY_RESPONSE', error: 'La respuesta de IA llegó vacía.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as {
        cues?: Array<{ start: number; end: number; original: string; translation: string }>;
      };

      const sanitized = (parsed.cues || [])
        .filter(
          (c) =>
            typeof c.start === 'number' &&
            typeof c.end === 'number' &&
            typeof c.original === 'string' &&
            typeof c.translation === 'string'
        )
        .map((c, idx) => ({
          id: `ai-${Date.now()}-${idx}`,
          start: Math.max(0, Math.min(c.start, safeDuration)),
          end: Math.max(Math.min(c.start + 1.5, safeDuration), Math.min(c.end, safeDuration)),
          original: c.original.trim(),
          translation: c.translation.trim(),
        }));

      res.json({ cues: sanitized, sourceLang, targetLang });
    } catch (err) {
      const apiError = extractApiError(err);
      res.status(apiError.status).json({ code: apiError.code, error: apiError.message });
    }
  });

  app.post('/api/subtitles/translate', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'AI_UNAVAILABLE',
        error: 'El servicio de traducción simultánea no está configurado. Verifica tu clave en Settings > Secrets.',
      });
      return;
    }

    const { cues, targetLang = 'en' } = req.body as {
      cues?: Array<{ id?: string; original: string }>;
      targetLang?: string;
    };

    if (!Array.isArray(cues) || cues.length === 0) {
      res.status(400).json({ code: 'BAD_REQUEST', error: 'No hay subtítulos para traducir.' });
      return;
    }

    const trimmedCues = cues.slice(0, 40).map((c, idx) => ({
      id: String(c.id || idx),
      text: String(c.original || '').slice(0, 260),
    }));

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Translate each subtitle line accurately and naturally into ${getLanguageName(targetLang)}:\n${JSON.stringify(trimmedCues)}`,
        system_instruction:
          'You are a simultaneous film translator. Preserve ids exactly and keep translations concise and idiomatic.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              translations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    translation: { type: 'string' },
                  },
                  required: ['id', 'translation'],
                },
              },
            },
            required: ['translations'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ code: 'EMPTY_RESPONSE', error: 'La traducción llegó vacía.' });
        return;
      }

      const parsed = JSON.parse(rawJson) as {
        translations?: Array<{ id: string; translation: string }>;
      };
      res.json({ translations: parsed.translations || [], targetLang });
    } catch (err) {
      const apiError = extractApiError(err);
      res.status(apiError.status).json({ code: apiError.code, error: apiError.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aether Glass server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
