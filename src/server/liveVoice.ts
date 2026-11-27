import type http from 'node:http';
import { URL } from 'node:url';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  executeLizaTool,
  getLisaRuntimeConfig,
  getLiveCatalogPromptContext,
  LIZA_HUMAN_PERSONA,
  lizaTools,
} from './gemini.ts';
import { getRecentAgentLearnings } from './astra.ts';

export interface LiveVoiceDiagnosticEntry {
  id: string;
  timestamp: string;
  event: 'session_started' | 'session_ready' | 'upstream_error' | 'session_closed' | 'tool_call' | 'config_blocked';
  lang: string;
  closeCode?: number;
  closeReason?: string;
  toolName?: string;
  detail?: string;
  message?: string;
}

const DIAGNOSTIC_LOG_LIMIT = 40;
const voiceDiagnosticsRing: LiveVoiceDiagnosticEntry[] = [];
let totalLiveSessions = 0;
let totalUpgradesOk = 0;
let totalUpstreamErrors = 0;
let activeLiveSessions = 0;

function sanitizeDiagnosticText(input?: unknown): string | undefined {
  if (input === undefined || input === null) return undefined;
  const raw = String(input)
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z\-_]{16,}/g, '[REDACTED_SECRET]')
    .trim();
  return raw ? raw.slice(0, 260) : undefined;
}

function recordDiagnostic(entry: Omit<LiveVoiceDiagnosticEntry, 'id' | 'timestamp'>): void {
  const cleanMessage = sanitizeDiagnosticText(entry.message);
  const cleanReason = sanitizeDiagnosticText(entry.closeReason);
  voiceDiagnosticsRing.unshift({
    id: `vd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
    closeReason: cleanReason,
    message: cleanMessage,
    detail: cleanMessage || cleanReason || entry.toolName || entry.event,
  });
  if (voiceDiagnosticsRing.length > DIAGNOSTIC_LOG_LIMIT) {
    voiceDiagnosticsRing.length = DIAGNOSTIC_LOG_LIMIT;
  }
}

export function getLiveVoiceDiagnostics() {
  const lisaCfg = getLisaRuntimeConfig();
  return {
    model: 'gemini-3.8-live',
    backupAgent: 'LIZA Backup Sales Representative (REST Chat + STT + TTS + Catalog)',
    backupAgentReady: true,
    apiVersion: 'v1alpha',
    voiceName: 'Kore',
    geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
    lisaEnabled: lisaCfg.enabled,
    activeSessions: activeLiveSessions,
    totalSessionsStarted: totalLiveSessions,
    totalSessionsSinceBoot: totalLiveSessions,
    totalUpgradesOk,
    totalUpstreamErrors,
    recentEvents: [...voiceDiagnosticsRing],
  };
}

export function attachLizaLiveWebSocket(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url || '/', 'http://localhost');
      if (parsedUrl.pathname !== '/ws/liza-live') {
        // Leave Vite HMR and other WebSocket upgrades untouched
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, parsedUrl);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, req: http.IncomingMessage, parsedUrl?: URL) => {
    // Check optional session cookie for authenticated order verification
    let wsUserContext: { userId?: string | null; userRole?: string | null } = {};
    try {
      const cookieHeader = req.headers.cookie || '';
      const match = cookieHeader.match(/(?:^|;\s*)sk_session=([^;]+)/);
      if (match?.[1]) {
        const { db } = await import('./db.ts');
        const row = db
          .prepare(
            `SELECT u.id, u.role, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`
          )
          .get(decodeURIComponent(match[1])) as { id: string; role: string; expires_at: string } | undefined;
        if (row && new Date(row.expires_at).getTime() > Date.now()) {
          wsUserContext = { userId: row.id, userRole: row.role };
        }
      }
    } catch {
      // Non-fatal; default to unauthenticated guest context
    }

    const langParam = parsedUrl?.searchParams.get('lang') || 'bilingual';
    const langInstruction =
      langParam === 'bn'
        ? 'The customer prefers natural conversational Bengali (বাংলা). Greet them warmly in Bengali.'
        : langParam === 'en'
        ? 'The customer prefers refined natural English, unless they switch to Bengali.'
        : 'Respond naturally in whichever language (Bengali / বাংলা or English) the customer speaks.';

    if (!process.env.GEMINI_API_KEY) {
      recordDiagnostic({
        event: 'config_blocked',
        lang: langParam,
        message: 'GEMINI_API_KEY missing in server environment',
      });
      clientWs.send(
        JSON.stringify({
          error: 'GEMINI_API_KEY is not configured on the server. Live neural voice requires server-side Gemini credentials.',
          backupAgentAvailable: false,
        })
      );
      clientWs.close();
      return;
    }

    const lisaCfg = getLisaRuntimeConfig();
    if (!lisaCfg.enabled) {
      recordDiagnostic({
        event: 'config_blocked',
        lang: langParam,
        message: 'LIZA voice session attempted while concierge disabled in admin settings',
      });
      clientWs.send(
        JSON.stringify({
          error:
            'LISA AI Concierge is temporarily paused by administration. Call Customer Helpline +8809658182256 or message WhatsApp +8801994717672.',
          backupAgentAvailable: false,
        })
      );
      clientWs.close();
      return;
    }

    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let closed = false;
    let handshakeTimeout: ReturnType<typeof setTimeout> | null = null;
    let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
    totalLiveSessions += 1;
    activeLiveSessions += 1;
    recordDiagnostic({
      event: 'session_started',
      lang: langParam,
      message: 'WebSocket live voice connection initiated',
    });

    const cleanupTimers = () => {
      if (handshakeTimeout) {
        clearTimeout(handshakeTimeout);
        handshakeTimeout = null;
      }
      if (keepaliveTimer) {
        clearInterval(keepaliveTimer);
        keepaliveTimer = null;
      }
    };

    // Keep Cloudflare/Vercel/Reverse-Proxy WebSockets alive across idle turns
    keepaliveTimer = setInterval(() => {
      if (!closed && clientWs.readyState === clientWs.OPEN) {
        try {
          clientWs.ping();
        } catch {
          // ignore
        }
      }
    }, 25_000);

    const connectLiveUpstream = async () => {
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        apiVersion: 'v1alpha',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const voiceName = 'Kore';
      const recentLearnings = getRecentAgentLearnings('liza', 5);
      const learningSnippet =
        recentLearnings.length > 0
          ? `\n\nRECENT ACCUMULATED INSIGHTS:\n${recentLearnings
              .map((l) => `- ${l.topic}: ${l.observation}`)
              .join('\n')}`
          : '';
      const catalogContext = getLiveCatalogPromptContext();

      const connectPromise = ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          tools: [{ functionDeclarations: lizaTools }],
          systemInstruction: `${LIZA_HUMAN_PERSONA}\n\n${lisaCfg.systemPromptBlock}${catalogContext}${learningSnippet}\n\n${langInstruction}\nRemember: Keep voice replies warm, brief (2–4 sentences), and natural with human conversational pacing.`,
        },
        callbacks: {
          onopen: () => {
            if (handshakeTimeout) {
              clearTimeout(handshakeTimeout);
              handshakeTimeout = null;
            }
            if (!closed && clientWs.readyState === clientWs.OPEN) {
              totalUpgradesOk += 1;
              recordDiagnostic({
                event: 'session_ready',
                lang: langParam,
                message: 'Upstream Gemini Live session ready',
              });
              clientWs.send(
                JSON.stringify({
                  ready: true,
                  model: 'gemini-3.8-live',
                  voiceName,
                  backupAgentReady: true,
                })
              );
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (closed || clientWs.readyState !== clientWs.OPEN) return;

            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }

            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }

            for (const call of message.toolCall?.functionCalls ?? []) {
              const fnName = call.name || '';
              let result: Record<string, unknown>;
              try {
                result = executeLizaTool(fnName, (call.args as Record<string, unknown>) || {}, wsUserContext);
                recordDiagnostic({
                  event: 'tool_call',
                  lang: langParam,
                  toolName: fnName,
                });
              } catch (toolErr) {
                result = { error: toolErr instanceof Error ? toolErr.message : 'Tool execution failed' };
                totalUpstreamErrors += 1;
                recordDiagnostic({
                  event: 'upstream_error',
                  lang: langParam,
                  toolName: fnName,
                  message: result.error as string,
                });
              }
              clientWs.send(
                JSON.stringify({
                  toolUsed: fnName,
                  suggestedProducts:
                    fnName === 'searchProducts' && Array.isArray(result.products)
                      ? result.products.slice(0, 3)
                      : undefined,
                })
              );
              try {
                session?.sendToolResponse({
                  functionResponses: [
                    {
                      id: call.id,
                      name: fnName,
                      response: result,
                    },
                  ],
                });
              } catch {
                // Ignore if upstream closed concurrently
              }
            }
          },
          onerror: (err: unknown) => {
            if (handshakeTimeout) {
              clearTimeout(handshakeTimeout);
              handshakeTimeout = null;
            }
            const e = err as { message?: string; error?: { message?: string } };
            const msg =
              err instanceof Error
                ? err.message
                : e?.message || e?.error?.message || `Live voice upstream error (${String(err)})`;
            totalUpstreamErrors += 1;
            recordDiagnostic({
              event: 'upstream_error',
              lang: langParam,
              message: msg,
            });
            if (!closed && clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ error: msg, backupAgentAvailable: true }));
            }
          },
          onclose: (ev?: { code?: number; reason?: string }) => {
            if (handshakeTimeout) {
              clearTimeout(handshakeTimeout);
              handshakeTimeout = null;
            }
            recordDiagnostic({
              event: 'session_closed',
              lang: langParam,
              closeCode: ev?.code,
              closeReason: ev?.reason,
            });
            if (!closed && clientWs.readyState === clientWs.OPEN) {
              clientWs.send(
                JSON.stringify({
                  closed: true,
                  closeCode: ev?.code,
                  closeReason: ev?.reason,
                  backupAgentAvailable: ev?.code !== 1000,
                })
              );
              clientWs.close();
            }
          },
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        handshakeTimeout = setTimeout(() => {
          reject(new Error('Upstream live voice handshake timed out after 10 seconds.'));
        }, 10_000);
      });

      return Promise.race([connectPromise, timeoutPromise]);
    };

    try {
      try {
        session = await connectLiveUpstream();
      } catch (firstErr) {
        if (closed) return;
        await new Promise((r) => setTimeout(r, 300));
        session = await connectLiveUpstream().catch(() => {
          throw firstErr;
        });
      }
    } catch (err) {
      cleanupTimers();
      activeLiveSessions = Math.max(0, activeLiveSessions - 1);
      totalUpstreamErrors += 1;
      const msg = err instanceof Error ? err.message : 'Unable to establish Gemini Live voice session.';
      recordDiagnostic({
        event: 'upstream_error',
        lang: langParam,
        message: msg,
      });
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify({ error: msg, backupAgentAvailable: true }));
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const payload = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (payload.audio) {
          session.sendRealtimeInput({
            audio: { data: payload.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (payload.text) {
          session.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: payload.text }] }],
            turnComplete: true,
          });
        }
      } catch {
        // Ignore malformed frame or closed upstream session
      }
    });

    clientWs.on('close', () => {
      cleanupTimers();
      if (!closed) {
        closed = true;
        activeLiveSessions = Math.max(0, activeLiveSessions - 1);
      }
      try {
        session?.close();
      } catch {
        // Ignore double-close
      }
    });
  });

  return wss;
}


