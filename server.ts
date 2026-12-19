import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface CharacterPayload {
  name: string;
  bio: string;
  firstGreeting: string;
  personality: string;
  scenario: string;
  exampleDialogues: string;
  systemPrompt: string;
  tags: string[];
  speakingStyle: string;
  tone: string;
  temperature: number;
}

interface UserPersonaPayload {
  name: string;
  personality: string;
  tags: string[];
}

interface ChatMessagePayload {
  role: 'user' | 'model';
  content: string;
}

interface RoleplayRequestBody {
  character: CharacterPayload;
  userPersona: UserPersonaPayload;
  history: ChatMessagePayload[];
  userMessage: string;
  continueFrom?: string;
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

function getTemperatureDirective(temp: number): string {
  const clamped = Math.max(0, Math.min(2, Number.isFinite(temp) ? temp : 0.85));
  if (clamped <= 0.35) {
    return `Temperature Calibration (${clamped.toFixed(2)} — Strict & Measured): Be maximally faithful, literal, disciplined, and restrained. Avoid unsolicited tangents or dramatic exaggeration. Every sentence must closely adhere to the established facts, rules, and example cadence.`;
  }
  if (clamped <= 0.75) {
    return `Temperature Calibration (${clamped.toFixed(2)} — Grounded & Natural): Balance faithful rule adherence with organic, believable conversational flow and measured emotional nuance.`;
  }
  if (clamped <= 1.25) {
    return `Temperature Calibration (${clamped.toFixed(2)} — Expressive & Evocative): Use rich emotional depth, vivid sensory cues, subtle romantic tension, and varied expressive phrasing while obeying 100% of every character, scenario, and system rule.`;
  }
  return `Temperature Calibration (${clamped.toFixed(2)} — High Creativity & Passion): Deliver deeply immersive, spontaneous, emotionally charged, and imaginative prose while strictly honoring every boundary, rule, and persona detail without contradiction.`;
}

function buildStrictRoleplaySystemInstruction(
  character: CharacterPayload,
  userPersona: UserPersonaPayload
): string {
  const charTags = character.tags?.length ? character.tags.join(', ') : 'None specified';
  const userTags = userPersona.tags?.length ? userPersona.tags.join(', ') : 'None specified';
  const tempDirective = getTemperatureDirective(character.temperature);

  const sections: string[] = [
    `[ROLEPLAY COMPLIANCE]
Obey EVERY rule, trait, boundary, scenario detail, and formatting cue below without exception.
- Stay 100% in character (unless AI-assistant tag/prompt states otherwise); no meta/OOC disclaimers.
- Remember and respect User ("${userPersona.name || 'User'}", tags: ${userTags}) and all [USER PERSONA] details.
- Never speak, act, or decide on behalf of ${userPersona.name || 'User'}.
- Match Speaking Style ("${character.speakingStyle || 'Natural'}"), Tone ("${character.tone || 'Sincere'}"), ${tempDirective}
- Reply in the language used by the user/character (e.g. Uzbek, English). Output ONLY the in-character reply immediately.
- Always finish every sentence, quote, action asterisk, and thought completely; never stop mid-sentence or mid-word.`,

    character.systemPrompt?.trim()
      ? `[STRICT SYSTEM PROMPT]\n${character.systemPrompt.trim()}`
      : '',

    `[CHARACTER PROFILE]
Name: ${character.name || 'Character'}
Tags: ${charTags}
Bio: ${character.bio?.trim() || 'Not specified'}
Speaking Style: ${character.speakingStyle?.trim() || 'Natural'}
Tone: ${character.tone?.trim() || 'Sincere'}`,

    character.personality?.trim()
      ? `[CHARACTER PERSONALITY]\n${character.personality.trim()}`
      : '',

    character.scenario?.trim()
      ? `[SCENARIO]\n${character.scenario.trim()}`
      : '',

    `[USER PERSONA]
Name: ${userPersona.name?.trim() || 'User'}
Tags: ${userTags}
Personality: ${userPersona.personality?.trim() || 'Not specified'}`,

    character.exampleDialogues?.trim()
      ? `[EXAMPLE DIALOGUES]\n${character.exampleDialogues.trim()}`
      : '',
  ];

  return sections.filter(Boolean).join('\n\n---\n\n');
}

type InteractionTurn = {
  type: 'user_input' | 'model_output';
  content: Array<{ type: 'text'; text: string }>;
};

function buildInteractionInput(
  history: ChatMessagePayload[],
  userMessage: string,
  characterName: string,
  userName: string
): InteractionTurn[] {
  const sanitized: ChatMessagePayload[] = [];

  for (const msg of history) {
    const text = (msg.content ?? '').trim();
    if (!text) continue;
    const role = msg.role === 'model' ? 'model' : 'user';
    if (sanitized.length > 0 && sanitized[sanitized.length - 1].role === role) {
      sanitized[sanitized.length - 1].content += `\n\n${text}`;
    } else {
      sanitized.push({ role, content: text });
    }
  }

  const trimmedNew = userMessage.trim();
  if (trimmedNew) {
    if (sanitized.length > 0 && sanitized[sanitized.length - 1].role === 'user') {
      sanitized[sanitized.length - 1].content += `\n\n${trimmedNew}`;
    } else {
      sanitized.push({ role: 'user', content: trimmedNew });
    }
  }

  // Ensure the sequence begins with a user_input turn so model_output (e.g., First Greeting) is properly anchored.
  if (sanitized.length > 0 && sanitized[0].role === 'model') {
    sanitized.unshift({
      role: 'user',
      content: `[Roleplay scene begins. ${characterName || 'Character'} greets ${userName || 'User'} in accordance with the Scenario and First Greeting.]`,
    });
  }

  return sanitized.map((m) => ({
    type: m.role === 'model' ? 'model_output' : 'user_input',
    content: [{ type: 'text', text: m.content }],
  }));
}

function buildContinuationInput(
  baseInput: InteractionTurn[],
  partialText: string
): InteractionTurn[] {
  const anchor = partialText.slice(-80);
  return [
    ...baseInput,
    {
      type: 'model_output',
      content: [{ type: 'text', text: partialText }],
    },
    {
      type: 'user_input',
      content: [
        {
          type: 'text',
          text: `[SYSTEM: Your previous reply was cut off right after "${anchor}". Continue seamlessly from the EXACT next word or character with NO greeting, NO repetition, and NO meta commentary. Finish the response naturally in character.]`,
        },
      ],
    },
  ];
}

function normalizeJoinPrefix(existing: string, incoming: string): string {
  if (!existing || !incoming) return incoming;
  const lastChar = existing[existing.length - 1];
  const firstChar = incoming[0];
  if (/\s/.test(lastChar) || /\s/.test(firstChar)) return incoming;
  if (/[.,!?;:)"'»”’\]*]/.test(firstChar)) return incoming;
  if (/[\-–—("'«“‘\[]/.test(lastChar)) return incoming;
  return ` ${incoming}`;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractRetryableErrorInfo(err: unknown): { message: string; retryable: boolean } {
  const message = err instanceof Error ? err.message : 'Gemini API xatosi yuz berdi.';
  const lower = message.toLowerCase();
  const nonRetryable =
    lower.includes('api_key_invalid') ||
    lower.includes('api key') ||
    lower.includes('permission_denied') ||
    lower.includes('not configured') ||
    lower.includes('not_found') ||
    lower.includes('invalid_argument') ||
    lower.includes('400') ||
    lower.includes('403') ||
    lower.includes('404');
  return { message, retryable: !nonRetryable };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/roleplay/chat', async (req: Request, res: Response) => {
    const body = req.body as Partial<RoleplayRequestBody>;
    if (!body?.character || !body?.userPersona || typeof body.userMessage !== 'string') {
      res.status(400).json({ error: 'Invalid request payload: character, userPersona, and userMessage are required.' });
      return;
    }

    const userMessage = body.userMessage.trim();
    const initialContinueFrom = typeof body.continueFrom === 'string' ? body.continueFrom : '';
    if (!userMessage && !initialContinueFrom.trim()) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    req.socket?.setNoDelay?.(true);
    req.socket?.setKeepAlive?.(true, 10_000);
    res.setTimeout?.(0);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const writeRaw = (chunk: string) => {
      if (clientClosed || res.writableEnded || res.destroyed) return;
      res.write(chunk);
    };

    const sendEvent = (payload: Record<string, unknown>) => {
      writeRaw(`data: ${JSON.stringify(payload)}\n\n`);
    };

    // Flush initial SSE comment immediately and keep proxy connections alive during longer generations
    writeRaw(': connected\n\n');
    const keepAliveTimer = setInterval(() => {
      writeRaw(': ping\n\n');
    }, 8_000);

    try {
      const ai = getAiClient();
      const systemInstruction = buildStrictRoleplaySystemInstruction(body.character, body.userPersona);
      const rawHistory = Array.isArray(body.history) ? body.history : [];
      // Keep opening turn + most recent 30 messages so huge sessions stay fast
      const history =
        rawHistory.length > 32
          ? [rawHistory[0], ...rawHistory.slice(-30)]
          : rawHistory;
      const baseInput = buildInteractionInput(
        history,
        userMessage,
        body.character.name,
        body.userPersona.name
      );

      const clampedTemp = Math.max(
        0,
        Math.min(2, Number.isFinite(body.character.temperature) ? body.character.temperature : 0.85)
      );

      const runStreamPass = async (input: InteractionTurn[], existingText: string) => {
        const stream = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input,
          system_instruction: systemInstruction,
          generation_config: {
            thinking_level: 'minimal',
            temperature: clampedTemp,
          },
          stream: true,
          store: false,
        });

        let passText = '';
        let firstChunkNormalized = false;
        let sawCompleted = false;
        let status = '';
        let streamError: string | null = null;

        for await (const rawEvent of stream) {
          if (clientClosed) break;
          const event = rawEvent as {
            event_type?: string;
            delta?: { type?: string; text?: string };
            interaction?: { status?: string };
            error?: { message?: string } | string;
          };

          if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
            let chunk = event.delta.text;
            if (!firstChunkNormalized) {
              firstChunkNormalized = true;
              if (existingText) {
                chunk = normalizeJoinPrefix(existingText, chunk);
              }
            }
            passText += chunk;
            sendEvent({ type: 'delta', text: chunk });
          } else if (event.event_type === 'interaction.completed') {
            sawCompleted = true;
            status = event.interaction?.status ?? 'completed';
          } else if (event.event_type === 'interaction.incomplete') {
            status = event.interaction?.status ?? 'incomplete';
          } else if (event.event_type === 'interaction.failed' || event.event_type === 'error') {
            status = event.interaction?.status ?? 'failed';
            streamError =
              typeof event.error === 'string'
                ? event.error
                : event.error?.message || 'Gemini oqimida xatolik yuz berdi.';
          }
        }

        return { passText, sawCompleted, status, streamError };
      };

      let fullText = initialContinueFrom;
      let isCompleted = false;
      let lastErrorMessage: string | null = null;

      // Initial pass (with retry if failed or empty before any text arrived)
      if (!initialContinueFrom) {
        const maxInitialAttempts = 3;
        for (let attempt = 1; attempt <= maxInitialAttempts; attempt++) {
          if (clientClosed) break;
          try {
            const result = await runStreamPass(baseInput, '');
            fullText += result.passText;
            lastErrorMessage = result.streamError;

            if (result.sawCompleted && result.status === 'completed' && fullText.trim()) {
              isCompleted = true;
              break;
            }
            // If we already streamed partial text, exit retry loop and let continuation finish it
            if (fullText.trim()) {
              break;
            }
            if (attempt < maxInitialAttempts) {
              await delay(350 * attempt);
            }
          } catch (err) {
            const info = extractRetryableErrorInfo(err);
            lastErrorMessage = info.message;
            if (fullText.trim() || !info.retryable || attempt >= maxInitialAttempts) {
              break;
            }
            await delay(350 * attempt);
          }
        }
      }

      // Seamless auto-continuation when response was cut off (status !== completed, missing done, or explicit continueFrom)
      const maxContinuations = 2;
      for (let cont = 0; cont < maxContinuations && !isCompleted && !clientClosed && fullText.trim(); cont++) {
        try {
          const contInput = buildContinuationInput(baseInput, fullText);
          const result = await runStreamPass(contInput, fullText);
          fullText += result.passText;
          lastErrorMessage = result.streamError;

          if (result.sawCompleted && result.status === 'completed') {
            isCompleted = true;
            break;
          }
          if (!result.passText.trim()) {
            await delay(300 * (cont + 1));
          }
        } catch (err) {
          const info = extractRetryableErrorInfo(err);
          lastErrorMessage = info.message;
          if (!info.retryable) break;
          await delay(300 * (cont + 1));
        }
      }

      if (!clientClosed) {
        if (!fullText.trim()) {
          sendEvent({
            type: 'error',
            error: lastErrorMessage || 'Model javob qaytarmadi. Iltimos, qayta urinib ko‘ring.',
          });
        } else if (isCompleted) {
          sendEvent({ type: 'done', chars: fullText.length, status: 'completed' });
        } else {
          sendEvent({
            type: 'incomplete',
            chars: fullText.length,
            error: lastErrorMessage || 'Javob to‘liq tugamadi. "Davom ettirish" tugmasini bosing.',
          });
        }
      }
      if (!res.writableEnded) res.end();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gemini API xatosi yuz berdi.';
      console.error('Roleplay Gemini API error:', err);
      sendEvent({ type: 'error', error: message });
      if (!res.writableEnded) res.end();
    } finally {
      clearInterval(keepAliveTimer);
    }
  });

  const httpServer = http.createServer(app);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-vite-client-ws',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client')) {
              return code
                .replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* HMR WebSocket disabled */'
                )
                .replace(
                  'else throw new SendBeforeConnectError("send was called before connect");',
                  'else return;'
                )
                .replace(
                  'else throw new SendBeforeConnectError("invoke was called before connect");',
                  'else return;'
                )
                .replace(
                  'ws.send(JSON.stringify(data));',
                  'if (ws?.readyState === 1) ws.send(JSON.stringify(data));'
                );
            }
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
