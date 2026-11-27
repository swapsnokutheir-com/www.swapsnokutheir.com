import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
  Phone,
  PhoneCall,
  PhoneOff,
  MessageCircle,
  MessageSquareText,
  AudioLines,
} from 'lucide-react';
import { COPY, type Lang } from '../data/i18n';
import type { LisaPublicConfig } from '../types/commerce';
import { LizaAudioWave, LizaVoiceOrb, type LizaOrbState, type LizaWaveState } from './LizaVoiceOrb';

interface LizaConciergeProps {
  open: boolean;
  lang: Lang;
  lisaConfig?: LisaPublicConfig;
  seoSettings?: Record<string, string>;
  initialPrompt?: string | null;
  autoStartVoice?: boolean;
  onConsumedInitialTrigger?: () => void;
  onClose: () => void;
  onOpenProductSlug: (slug: string) => void;
}

interface SuggestedProduct {
  slug?: string;
  sku?: string;
  name: string;
  name_bn?: string;
  price_bdt: number;
  stock_qty?: number;
}

interface ChatMsg {
  role: 'user' | 'model';
  text: string;
  toolsUsed?: string[];
  suggestedProducts?: SuggestedProduct[];
  agentMode?: 'primary_gemini' | 'backup_sales_representative';
}

type VoiceLangMode = 'bilingual' | 'bn' | 'en';

function resampleFloat32To16k(input: Float32Array, sourceRate: number): Float32Array {
  if (!sourceRate || Math.abs(sourceRate - 16000) < 50) {
    return input;
  }
  const ratio = sourceRate / 16000;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    output[i] = s0 + (s1 - s0) * frac;
  }
  return output;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function float32ToInt16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Int16ToFloat32(base64: string): Float32Array {
  const bytes = base64ToUint8Array(base64);
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export function LizaConcierge({
  open,
  lang,
  lisaConfig,
  seoSettings = {},
  initialPrompt = null,
  autoStartVoice = false,
  onConsumedInitialTrigger,
  onClose,
  onOpenProductSlug,
}: LizaConciergeProps) {
  const t = COPY[lang].liza;
  const lisaEnabled = lisaConfig?.enabled ?? true;
  const displayTitle = lisaConfig?.displayName || t.title;
  const [voiceLang, setVoiceLang] = useState<VoiceLangMode>(lang === 'bn' ? 'bn' : 'bilingual');
  const [stageMode, setStageMode] = useState<'orb' | 'thread'>('orb');
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'model',
      text:
        lang === 'bn'
          ? 'আসসালামু আলাইকুম! আমি লিজা — স্বপ্নকুঠিরের (Swapno Kutheir) ফ্যাশন কনসিয়ার্জ। ভয়েস বাবলে ট্যাপ করে সরাসরি কথা বলুন অথবা লিখে জানান।'
          : 'Welcome to Swapno Kutheir (swapsnokutheir.com). I am LIZA, your personal bilingual fashion concierge. Tap the voice sphere to speak naturally in English or বাংলা, or switch to messages anytime.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [micConsentOpen, setMicConsentOpen] = useState(false);
  const [micConsentGranted, setMicConsentGranted] = useState(false);
  const [pendingAction, setPendingAction] = useState<'live' | 'note' | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  // Live Neural Voice Call state (gemini-3.8-live WebSocket)
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'>('idle');
  const [liveMuted, setLiveMuted] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [liveSpeakingModel, setLiveSpeakingModel] = useState(false);
  const [liveCaption, setLiveCaption] = useState<string>('');
  const [activeAnalyser, setActiveAnalyser] = useState<AnalyserNode | null>(null);
  const [backupAgentActive, setBackupAgentActive] = useState(false);

  // Callback / WhatsApp / Human Desk Handoff Panel
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [handoffChannel, setHandoffChannel] = useState<'whatsapp' | 'voice_call' | 'human_desk'>('whatsapp');
  const [handoffName, setHandoffName] = useState('');
  const [handoffPhone, setHandoffPhone] = useState('');
  const [handoffNote, setHandoffNote] = useState('');
  const [handoffStatus, setHandoffStatus] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const ttsCtxRef = useRef<AudioContext | null>(null);
  const ttsSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const ttsAnalyserRef = useRef<AnalyserNode | null>(null);

  // Live WebSocket & Web Audio refs (avoid stale closures in audio callbacks)
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const liveMutedRef = useRef<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const handshakeTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const userEndedRef = useRef<boolean>(false);
  const reconnectAttemptRef = useRef<number>(0);

  useEffect(() => {
    liveMutedRef.current = liveMuted;
  }, [liveMuted]);

  useEffect(() => {
    if (stageMode === 'thread') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, liveStatus, stageMode]);

  useEffect(() => {
    if (liveSpeakingModel && outputAnalyserRef.current) {
      setActiveAnalyser(outputAnalyserRef.current);
    } else if (liveStatus === 'connected' && !liveMuted && inputAnalyserRef.current) {
      setActiveAnalyser(inputAnalyserRef.current);
    } else if (speaking && ttsAnalyserRef.current) {
      setActiveAnalyser(ttsAnalyserRef.current);
    } else if (!recording) {
      setActiveAnalyser(null);
    }
  }, [liveSpeakingModel, liveStatus, liveMuted, speaking, recording]);

  const clearVoiceTimers = () => {
    if (handshakeTimerRef.current !== null) {
      window.clearTimeout(handshakeTimerRef.current);
      handshakeTimerRef.current = null;
    }
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  const stopQueuedOutputAudio = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setLiveSpeakingModel(false);
  };

  const cleanupLiveResources = () => {
    clearVoiceTimers();
    stopQueuedOutputAudio();
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;
    inputAnalyserRef.current = null;
    outputAnalyserRef.current = null;
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.close(1000, 'Session closed');
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setLiveSpeakingModel(false);
    setActiveAnalyser(null);
  };

  const activateBackupSalesAgent = (reason?: string) => {
    setBackupAgentActive(true);
    setLiveStatus('idle');
    setLiveError('');
    setLiveCaption(
      reason ||
        (voiceLang === 'bn'
          ? 'লাইভ ওয়েবসকেট ব্যস্ত থাকায় লিজা ব্যাকআপ সেলস প্রতিনিধি সক্রিয় হয়েছে — ভয়েস বাটন বা টেক্সটে কথা বলুন।'
          : 'LIZA Backup Sales Representative is active — tap the voice mic or ask below for instant product & loyalty advice.')
    );
  };

  const endLiveCall = () => {
    userEndedRef.current = true;
    reconnectAttemptRef.current = 0;
    cleanupLiveResources();
    setLiveStatus('idle');
    setLiveCaption('');
  };

  const stopAudio = () => {
    if (ttsSourceRef.current) {
      try {
        ttsSourceRef.current.stop();
        ttsSourceRef.current.disconnect();
      } catch {
        // Already stopped
      }
      ttsSourceRef.current = null;
    }
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
    if (ttsCtxRef.current) {
      void ttsCtxRef.current.close().catch(() => {});
      ttsCtxRef.current = null;
    }
    ttsAnalyserRef.current = null;
    setSpeaking(false);
  };

  useEffect(() => {
    if (!open) {
      endLiveCall();
      stopAudio();
    }
    return () => {
      endLiveCall();
      stopAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (initialPrompt && initialPrompt.trim()) {
      setStageMode('thread');
      const promptText = initialPrompt.trim();
      onConsumedInitialTrigger?.();
      void sendMessage(promptText);
    } else if (autoStartVoice) {
      setStageMode('orb');
      onConsumedInitialTrigger?.();
      void startLiveCall();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt, autoStartVoice]);

  if (!open) return null;

  const schedulePcmChunk = (base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume();
    }
    const float32 = base64Int16ToFloat32(base64Pcm);
    const buffer = outCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    if (outputAnalyserRef.current) {
      src.connect(outputAnalyserRef.current);
    } else {
      src.connect(outCtx.destination);
    }

    const startAt = Math.max(outCtx.currentTime, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    setLiveSpeakingModel(true);

    activeSourcesRef.current.push(src);
    src.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
      if (activeSourcesRef.current.length === 0) {
        setLiveSpeakingModel(false);
      }
    };
  };

  const startLiveCall = async (isReconnect = false) => {
    if (!micConsentGranted) {
      setPendingAction('live');
      setMicConsentOpen(true);
      return;
    }
    if (!isReconnect && (liveStatus === 'connecting' || liveStatus === 'connected' || liveStatus === 'reconnecting')) {
      return;
    }

    cleanupLiveResources();
    stopAudio();
    userEndedRef.current = false;
    if (!isReconnect) {
      reconnectAttemptRef.current = 0;
      setLiveError('');
      setLiveCaption('');
    }
    setLiveStatus(isReconnect ? 'reconnecting' : 'connecting');
    setStageMode('orb');

    let earlyOutputCtx: AudioContext | null = null;
    try {
      // Unlock 24kHz playback AudioContext synchronously within the user click gesture
      earlyOutputCtx = new AudioContext({ sampleRate: 24000 });
      outputCtxRef.current = earlyOutputCtx;
      nextStartTimeRef.current = earlyOutputCtx.currentTime;
      const outputAnalyser = earlyOutputCtx.createAnalyser();
      outputAnalyser.fftSize = 128;
      outputAnalyser.smoothingTimeConstant = 0.76;
      outputAnalyser.connect(earlyOutputCtx.destination);
      outputAnalyserRef.current = outputAnalyser;
      if (earlyOutputCtx.state === 'suspended') {
        void earlyOutputCtx.resume();
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      if (inputCtx.state === 'suspended') {
        await inputCtx.resume();
      }
      if (earlyOutputCtx.state === 'suspended') {
        await earlyOutputCtx.resume();
      }

      const inputAnalyser = inputCtx.createAnalyser();
      inputAnalyser.fftSize = 128;
      inputAnalyser.smoothingTimeConstant = 0.78;
      inputAnalyserRef.current = inputAnalyser;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const customWsOrigin = (import.meta.env.VITE_LIZA_WS_ORIGIN || '').trim().replace(/\/+$/, '');
      const wsBase = customWsOrigin || `${proto}//${window.location.host}`;
      const ws = new WebSocket(`${wsBase}/ws/liza-live?lang=${voiceLang}`);
      wsRef.current = ws;
      let sessionReady = false;

      // 10s WebSocket handshake timeout -> seamlessly transition to Backup Sales Representative
      handshakeTimerRef.current = window.setTimeout(() => {
        if (!sessionReady && wsRef.current === ws) {
          userEndedRef.current = true;
          cleanupLiveResources();
          activateBackupSalesAgent(
            voiceLang === 'bn'
              ? 'লাইভ কল হ্যান্ডশেক টাইমআউট — লিজা ব্যাকআপ সেলস প্রতিনিধি চালু হয়েছে। নিচের ভয়েস নোট বা চ্যাটে জিজ্ঞেস করুন।'
              : 'Live voice channel took too long — switched automatically to LIZA Backup Sales Representative.'
          );
        }
      }, 10000);

      let pendingUserText = '';
      let pendingModelText = '';

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            turnComplete?: boolean;
            toolUsed?: string;
            suggestedProducts?: SuggestedProduct[];
            error?: string;
            backupAgentAvailable?: boolean;
            closed?: boolean;
            closeCode?: number;
            closeReason?: string;
          };

          if (msg.error) {
            userEndedRef.current = true;
            cleanupLiveResources();
            if (msg.backupAgentAvailable) {
              activateBackupSalesAgent();
            } else {
              setLiveError(msg.error);
              setLiveStatus('error');
            }
            return;
          }

          if (msg.ready) {
            sessionReady = true;
            reconnectAttemptRef.current = 0;
            setBackupAgentActive(false);
            if (handshakeTimerRef.current !== null) {
              window.clearTimeout(handshakeTimerRef.current);
              handshakeTimerRef.current = null;
            }
            setLiveError('');
            setLiveStatus('connected');
            setActiveAnalyser(inputAnalyser);
            ws.send(
              JSON.stringify({
                text:
                  voiceLang === 'bn'
                    ? 'গ্রাহক লাইভ ভয়েস কলে যুক্ত হয়েছেন। খুব আন্তরিকভাবে ছোট এক লাইনে সালাম দিয়ে জিজ্ঞেস করুন আজ কী ধরনের পোশাক বা সাইজ খুঁজছেন।'
                    : 'The customer just joined the live voice call. Greet them warmly in 1 natural sentence and ask how you can help with their wardrobe today.',
              })
            );
          }

          if (msg.audio) {
            schedulePcmChunk(msg.audio);
          }

          if (msg.interrupted) {
            stopQueuedOutputAudio();
            pendingModelText = '';
          }

          if (msg.inputTranscript) {
            pendingUserText += msg.inputTranscript;
            setLiveCaption(pendingUserText.trim());
          }

          if (msg.outputTranscript) {
            pendingModelText += msg.outputTranscript;
            setLiveCaption(pendingModelText.trim());
          }

          if (msg.toolUsed) {
            const toolName = msg.toolUsed;
            const prods = Array.isArray(msg.suggestedProducts) ? msg.suggestedProducts : undefined;
            setMessages((prev) => [
              ...prev,
              {
                role: 'model',
                text: `Checked catalogue (${toolName})`,
                toolsUsed: [toolName],
                suggestedProducts: prods,
              },
            ]);
          }

          if (msg.turnComplete) {
            const capturedUser = pendingUserText.trim();
            const capturedModel = pendingModelText.trim();
            pendingUserText = '';
            pendingModelText = '';
            if (capturedModel) setLiveCaption(capturedModel);
            if (capturedUser || capturedModel) {
              setMessages((prev) => {
                const next = [...prev];
                if (capturedUser) next.push({ role: 'user', text: capturedUser });
                if (capturedModel) next.push({ role: 'model', text: capturedModel });
                return next;
              });
            }
          }

          if (msg.closed) {
            userEndedRef.current = true;
            cleanupLiveResources();
            if (msg.closeCode && msg.closeCode !== 1000 && msg.backupAgentAvailable !== false) {
              activateBackupSalesAgent();
            } else if (msg.closeCode && msg.closeCode !== 1000) {
              const reasonDetail = msg.closeReason
                ? `${msg.closeReason} (code ${msg.closeCode})`
                : `Live voice closed (code ${msg.closeCode}).`;
              setLiveError(reasonDetail);
              setLiveStatus('error');
            } else {
              setLiveStatus('idle');
            }
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onerror = () => {
        if (wsRef.current !== ws) return;
        setLiveError(
          voiceLang === 'bn'
            ? 'লাইভ ওয়েবসকেট ভয়েস চ্যানেল বিঘ্নিত হয়েছে।'
            : 'Live WebSocket voice channel interrupted.'
        );
      };

      ws.onclose = (ev) => {
        if (wsRef.current !== ws) return;
        const wasEndedByUser = userEndedRef.current;
        cleanupLiveResources();

        if (wasEndedByUser || ev.code === 1000) {
          setLiveStatus('idle');
          return;
        }

        if (reconnectAttemptRef.current < 2) {
          const attempt = reconnectAttemptRef.current + 1;
          reconnectAttemptRef.current = attempt;
          const backoffMs = attempt === 1 ? 800 : 1600;
          setLiveStatus('reconnecting');
          setLiveError(
            voiceLang === 'bn'
              ? `সংযোগ পুনঃস্থাপন চেষ্টা করা হচ্ছে (${attempt}/২)...`
              : `Connection interrupted (code ${ev.code}). Reconnecting (${attempt}/2)...`
          );
          reconnectTimerRef.current = window.setTimeout(() => {
            if (!userEndedRef.current) {
              void startLiveCall(true);
            }
          }, backoffMs);
          return;
        }

        activateBackupSalesAgent();
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      const actualInputRate = inputCtx.sampleRate || 16000;

      processor.onaudioprocess = (e) => {
        if (liveMutedRef.current) return;
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
        const rawChannel = e.inputBuffer.getChannelData(0);
        const resampled = resampleFloat32To16k(rawChannel, actualInputRate);
        const base64 = float32ToInt16Base64(resampled);
        wsRef.current.send(JSON.stringify({ audio: base64 }));
      };

      source.connect(inputAnalyser);
      source.connect(processor);
      processor.connect(inputCtx.destination);
    } catch {
      if (earlyOutputCtx && outputCtxRef.current === earlyOutputCtx) {
        void earlyOutputCtx.close().catch(() => {});
      }
      cleanupLiveResources();
      setLiveError(
        voiceLang === 'bn'
          ? 'মাইক্রোফোন অনুমতি পাওয়া যায়নি অথবা অডিও ডিভাইস প্রস্তুত নয়।'
          : 'Microphone permission denied or audio device unavailable.'
      );
      setLiveStatus('error');
    }
  };

  const playVoiceResponse = async (text: string) => {
    if (!voiceReplyEnabled) return;
    stopAudio();
    try {
      const ctx = new AudioContext({ sampleRate: 24000 });
      ttsCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const res = await fetch('/api/v1/liza/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, lang: voiceLang }),
      });
      if (!res.ok) {
        stopAudio();
        return;
      }
      const data = await res.json();
      if (!data.audioBase64) {
        stopAudio();
        return;
      }

      const bytes = base64ToUint8Array(data.audioBase64);
      setLiveCaption(text);

      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const exactBuffer = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(exactBuffer).set(bytes);
        const decoded = await ctx.decodeAudioData(exactBuffer);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.78;
        const srcNode = ctx.createBufferSource();
        srcNode.buffer = decoded;
        srcNode.connect(analyser);
        analyser.connect(ctx.destination);
        ttsAnalyserRef.current = analyser;
        ttsSourceRef.current = srcNode;
        setActiveAnalyser(analyser);
        setSpeaking(true);

        srcNode.onended = () => {
          ttsSourceRef.current = null;
          setSpeaking(false);
          setActiveAnalyser(null);
        };
        srcNode.start(0);
      } catch {
        const wavBytes = new Uint8Array(bytes.byteLength);
        wavBytes.set(bytes);
        const blob = new Blob([wavBytes.buffer], { type: data.mimeType || 'audio/wav' });
        const objectUrl = URL.createObjectURL(blob);
        activeObjectUrlRef.current = objectUrl;
        const audio = new Audio(objectUrl);
        activeAudioRef.current = audio;
        setSpeaking(true);
        audio.onended = () => {
          setSpeaking(false);
          setActiveAnalyser(null);
          if (activeObjectUrlRef.current === objectUrl) {
            URL.revokeObjectURL(objectUrl);
            activeObjectUrlRef.current = null;
          }
        };
        await audio.play().catch(() => {
          setSpeaking(false);
          setActiveAnalyser(null);
        });
      }
    } catch {
      setSpeaking(false);
      setActiveAnalyser(null);
    }
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;
    stopAudio();

    if (liveStatus === 'connected' && wsRef.current?.readyState === WebSocket.OPEN) {
      setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
      setLiveCaption(trimmed);
      setInput('');
      wsRef.current.send(JSON.stringify({ text: trimmed }));
      return;
    }

    const nextHistory = [...messages, { role: 'user' as const, text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/v1/liza/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          lang: voiceLang,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: 'model', text: `LIZA notice: ${data.error || 'Unable to process request.'}` },
        ]);
        return;
      }
      if (data.agentMode === 'backup_sales_representative') {
        setBackupAgentActive(true);
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: data.reply,
          toolsUsed: data.toolsUsed,
          suggestedProducts: Array.isArray(data.suggestedProducts) ? data.suggestedProducts : undefined,
          agentMode: data.agentMode,
        },
      ]);
      setLiveCaption(data.reply);
      void playVoiceResponse(data.reply);
    } catch {
      setMessages((prev) => [...prev, { role: 'model', text: 'Connection error reaching LIZA backend.' }]);
    } finally {
      setLoading(false);
    }
  };

  const startVoiceCapture = async () => {
    if (!micConsentGranted) {
      setPendingAction('note');
      setMicConsentOpen(true);
      return;
    }
    stopAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      const srcNode = ctx.createMediaStreamSource(stream);
      srcNode.connect(analyser);
      setActiveAnalyser(analyser);

      const preferredMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((mime) =>
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(mime)
      );
      const recorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        void ctx.close().catch(() => {});
        setActiveAnalyser(null);
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setMessages((prev) => [
            ...prev,
            { role: 'model', text: 'Voice clip was too short. Hold or speak clearly before stopping.' },
          ]);
          return;
        }
        setTranscribing(true);
        const reader = new FileReader();
        reader.onerror = () => {
          setTranscribing(false);
        };
        reader.onload = async () => {
          try {
            const dataUrl = String(reader.result || '');
            const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
            const res = await fetch('/api/v1/liza/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' }),
            });
            const data = await res.json();
            if (res.ok && data.transcript) {
              setTranscribing(false);
              void sendMessage(data.transcript);
            } else {
              setTranscribing(false);
              setMessages((prev) => [
                ...prev,
                { role: 'model', text: data.error || 'Could not transcribe voice input.' },
              ]);
            }
          } catch {
            setTranscribing(false);
            setMessages((prev) => [
              ...prev,
              { role: 'model', text: 'Could not transcribe voice input.' },
            ]);
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'model', text: 'Microphone access was denied by your browser.' },
      ]);
    }
  };

  const stopVoiceCapture = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const submitHandoff = async (e: React.FormEvent) => {
    e.preventDefault();
    setHandoffStatus('');
    if (handoffChannel === 'human_desk') {
      const inqRes = await fetch('/api/v1/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inquiryType: 'lisa_escalation',
          name: handoffName.trim() || 'LISA Escalation Customer',
          phone: handoffPhone.trim(),
          subject: 'LISA AI Human Support Escalation',
          message: handoffNote.trim() || 'Requested human desk follow-up via LISA AI Drawer.',
          sourceChannel: 'liza',
        }),
      });
      const inqData = await inqRes.json();
      if (!inqRes.ok) {
        setHandoffStatus(inqData.error || 'Could not log support escalation.');
        return;
      }
      setHandoffStatus(`Escalated to Swapno Kutheir Human Desk (${inqData.inquiry?.id || 'logged'}).`);
      setHandoffNote('');
      return;
    }

    const [res] = await Promise.all([
      fetch('/api/v1/liza/handoff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: handoffChannel,
          phone: handoffPhone,
          note: handoffNote || 'Stylist follow-up requested via LIZA',
          lang: voiceLang,
        }),
      }),
      fetch('/api/v1/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inquiryType: 'lisa_escalation',
          name: handoffName.trim() || 'LISA Callback Customer',
          phone: handoffPhone.trim(),
          subject: `LISA ${handoffChannel === 'whatsapp' ? 'WhatsApp' : 'Voice Callback'} Request`,
          message: handoffNote.trim() || 'Stylist follow-up requested via LIZA',
          sourceChannel: 'liza',
        }),
      }).catch(() => null),
    ]);
    const data = await res.json();
    if (!res.ok) {
      setHandoffStatus(data.error || 'Could not submit follow-up request.');
      return;
    }
    setHandoffStatus(data.message);
    setHandoffNote('');
  };

  const isMicActive = recording || (liveStatus === 'connected' && !liveMuted);

  const orbState: LizaOrbState =
    liveStatus === 'reconnecting'
      ? 'reconnecting'
      : liveStatus === 'error'
      ? 'error'
      : liveStatus === 'connecting'
      ? 'connecting'
      : liveSpeakingModel || speaking
      ? 'speaking'
      : isMicActive
      ? 'listening'
      : transcribing || loading
      ? 'thinking'
      : 'idle';

  const waveState: LizaWaveState = transcribing ? 'transcribing' : orbState;
  const isVoiceProcessing =
    isMicActive ||
    liveStatus === 'connecting' ||
    liveStatus === 'reconnecting' ||
    liveSpeakingModel ||
    speaking ||
    transcribing ||
    loading;

  const orbStateCopy =
    transcribing
      ? voiceLang === 'bn'
        ? 'ভয়েস প্রসেস হচ্ছে...'
        : 'Processing your voice...'
      : orbState === 'reconnecting'
      ? voiceLang === 'bn'
        ? 'ভয়েস সংযোগ পুনঃস্থাপন হচ্ছে...'
        : 'Reconnecting live voice session...'
      : orbState === 'error'
      ? voiceLang === 'bn'
        ? 'ভয়েস সেশন বিঘ্নিত হয়েছে'
        : 'Voice session needs attention'
      : orbState === 'connecting'
      ? voiceLang === 'bn'
        ? 'লিজার সাথে সংযুক্ত হচ্ছে...'
        : 'Connecting to LIZA...'
      : orbState === 'speaking'
      ? voiceLang === 'bn'
        ? 'লিজা কথা বলছে'
        : 'LIZA is speaking'
      : orbState === 'listening'
      ? voiceLang === 'bn'
        ? 'শুনছি — স্বাভাবিকভাবে কথা বলুন'
        : 'Listening — speak naturally'
      : orbState === 'thinking'
      ? voiceLang === 'bn'
        ? 'কালেকশন ও মাপ দেখা হচ্ছে...'
        : 'Checking collection & tailoring notes...'
      : backupAgentActive
      ? voiceLang === 'bn'
        ? 'ব্যাকআপ সেলস প্রতিনিধি সক্রিয় — ভয়েস বাটন বা টেক্সটে জিজ্ঞেস করুন'
        : 'Backup Sales Agent Active — Tap Mic or Ask Below'
      : voiceLang === 'bn'
      ? 'ভয়েস কথা শুরু করতে গোল বাবলে ট্যাপ করুন'
      : 'Tap the voice sphere to start a natural conversation';

  const latestMessage = messages[messages.length - 1]?.text || '';
  const captionDisplay = liveCaption || latestMessage;

  const quickPrompts =
    voiceLang === 'bn'
      ? [
          { label: 'কালো টি-শার্ট (রাউন্ড ও ভি-নেক)', prompt: 'আমার একটি কালো টি-শার্ট প্রয়োজন — কী কী মডেল ও কালার আছে?' },
          { label: 'শুধু ঘুরে দেখছি · মান ও লয়্যালটি জানুন', prompt: 'আমি শুধু ওয়েবসাইট ঘুরে দেখছি, স্বপ্নকুঠিরের পোশাক, কোয়ালিটি ও মেম্বারশিপ সম্পর্কে বলুন।' },
        ]
      : [
          { label: 'Black T-Shirt (Round & V-Neck)', prompt: 'I need a black t-shirt — show me the neck styles, colors, and prices.' },
          { label: 'Just Visiting · Quality & Loyalty', prompt: 'I am just visiting today without buying yet — tell me about your company, fabric quality, and loyalty rewards.' },
        ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#17243A]/60 backdrop-blur-xs">
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-white/15 bg-[#17243A] text-[#F7F5F0]"
        role="dialog"
        aria-modal="true"
        aria-label="LIZA Concierge"
      >
        {/* Minimal Luxury Top Bar */}
        <div className="flex items-center justify-between border-b border-white/15 bg-[#0F1A2C] px-5 py-3.5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F7F5F0]">{displayTitle}</h2>
            <p className="text-[11px] text-[#B8AA96]">
              {lisaConfig?.businessHours ? `${t.subtitle} · ${lisaConfig.businessHours}` : t.subtitle}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStageMode((m) => (m === 'orb' ? 'thread' : 'orb'))}
              title={stageMode === 'orb' ? 'Switch to Message Thread' : 'Switch to Voice Sphere'}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 bg-[#17243A] px-2.5 text-[11px] font-medium text-[#F7F5F0] hover:border-[#D6C19A] cursor-pointer"
            >
              {stageMode === 'orb' ? (
                <>
                  <MessageSquareText className="h-3.5 w-3.5 text-[#D6C19A]" />
                  Thread
                </>
              ) : (
                <>
                  <AudioLines className="h-3.5 w-3.5 text-[#D6C19A]" />
                  Voice Orb
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (speaking) stopAudio();
                setVoiceReplyEnabled((v) => !v);
              }}
              title="Toggle Voice Playback"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 text-[#B8AA96] hover:text-[#F7F5F0] cursor-pointer"
            >
              {voiceReplyEnabled ? <Volume2 className="h-4 w-4 text-[#D6C19A]" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                stopAudio();
                endLiveCall();
                onClose();
              }}
              aria-label="Close LIZA"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 text-[#B8AA96] hover:text-[#F7F5F0] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Language Selector & Callback Bar */}
        <div className="border-b border-white/10 bg-[#121E31] px-5 py-2.5 flex items-center justify-between gap-2">
          <div className="inline-flex rounded border border-white/15 bg-[#0F1A2C] p-0.5 text-[11px] font-medium">
            {(['bilingual', 'bn', 'en'] as VoiceLangMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setVoiceLang(m)}
                disabled={liveStatus === 'connected' || liveStatus === 'reconnecting'}
                className={`rounded px-2 py-1 whitespace-nowrap cursor-pointer ${
                  voiceLang === m ? 'bg-[#D6C19A] text-[#17243A] font-semibold' : 'text-[#B8AA96] hover:text-[#F7F5F0]'
                } disabled:opacity-60`}
              >
                {m === 'bilingual' ? 'বাং + EN' : m === 'bn' ? 'বাংলা' : 'English'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setHandoffOpen((v) => !v)}
            className="text-[11px] text-[#D6C19A] hover:underline whitespace-nowrap cursor-pointer"
          >
            {handoffOpen ? 'Hide Callback' : 'WhatsApp / Phone Callback'}
          </button>
        </div>

        {/* Optional Phone Call / WhatsApp / Human Desk Handoff Form */}
        {handoffOpen && (
          <form onSubmit={submitHandoff} className="border-b border-white/15 bg-[#0F1A2C] px-5 py-3 space-y-2 text-xs">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setHandoffChannel('whatsapp')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 border cursor-pointer ${
                  handoffChannel === 'whatsapp' ? 'border-[#D6C19A] text-[#D6C19A]' : 'border-white/15 text-[#B8AA96]'
                }`}
              >
                <MessageCircle className="h-3 w-3" /> WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setHandoffChannel('voice_call')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 border cursor-pointer ${
                  handoffChannel === 'voice_call' ? 'border-[#D6C19A] text-[#D6C19A]' : 'border-white/15 text-[#B8AA96]'
                }`}
              >
                <Phone className="h-3 w-3" /> Phone Callback
              </button>
              <button
                type="button"
                onClick={() => setHandoffChannel('human_desk')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 border cursor-pointer ${
                  handoffChannel === 'human_desk' ? 'border-[#D6C19A] text-[#D6C19A]' : 'border-white/15 text-[#B8AA96]'
                }`}
              >
                Human Support Desk
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={handoffName}
                onChange={(e) => setHandoffName(e.target.value)}
                placeholder="Your Name"
                className="w-full rounded border border-white/15 bg-[#17243A] px-2.5 py-1.5 text-xs text-[#F7F5F0]"
              />
              <input
                required
                value={handoffPhone}
                onChange={(e) => setHandoffPhone(e.target.value)}
                placeholder="+8801XXXXXXXXX"
                className="w-full rounded border border-white/15 bg-[#17243A] px-2.5 py-1.5 text-xs text-[#F7F5F0]"
              />
            </div>
            <div className="flex gap-2">
              <input
                value={handoffNote}
                onChange={(e) => setHandoffNote(e.target.value)}
                placeholder="Topic (e.g. Size help / B2B order)"
                className="flex-1 rounded border border-white/15 bg-[#17243A] px-2.5 py-1.5 text-xs text-[#F7F5F0]"
              />
              <button type="submit" className="rounded bg-[#D6C19A] px-3 py-1.5 font-semibold text-[#17243A] cursor-pointer">
                Submit
              </button>
            </div>
            {handoffStatus && <p className="text-[11px] text-[#D6C19A]">{handoffStatus}</p>}
          </form>
        )}

        {!lisaEnabled && (
          <div className="m-4 rounded-lg border border-[#D99A45]/50 bg-[#D99A45]/12 p-4 space-y-2.5 text-xs text-[#F7F5F0]">
            <div className="font-semibold text-[#D6C19A]">
              {lang === 'bn' ? 'LISA AI বর্তমানে বিরতিতে রয়েছে' : 'LISA AI Concierge is Currently Offline'}
            </div>
            <p className="leading-relaxed text-[#B8AA96]">
              {lang === 'bn'
                ? 'সরাসরি সহায়তার জন্য অফিসিয়াল হেল্পলাইন বা হোয়াটসঅ্যাপে যোগাযোগ করুন, অথবা উপরের Human Support Desk ব্যবহার করুন।'
                : 'For immediate help, please contact our official Helpline or WhatsApp Desk, or use the Human Support Desk callback above.'}
            </p>
            <div className="flex flex-wrap gap-2 font-mono-tabular">
              <a
                href={`tel:${seoSettings.support_phone || '+8809658182256'}`}
                className="rounded border border-white/20 bg-[#0F1A2C] px-2.5 py-1 text-[#F7F5F0]"
              >
                Helpline: {seoSettings.support_phone || '+8809658182256'}
              </a>
              <a
                href={`https://wa.me/${(seoSettings.whatsapp_number || '+8801994717672').replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded border border-[#32856A]/50 bg-[#32856A]/20 px-2.5 py-1 text-[#F7F5F0]"
              >
                WhatsApp: {seoSettings.whatsapp_number || '+8801994717672'}
              </a>
            </div>
          </div>
        )}

        {/* Mic Consent Prompt */}
        {micConsentOpen && !micConsentGranted && (
          <div className="m-4 rounded-md border border-[#D6C19A]/45 bg-[#0F1A2C] p-4 space-y-3 text-xs">
            <p className="text-[#F7F5F0]">{t.micConsentPrompt}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMicConsentGranted(true);
                  setMicConsentOpen(false);
                  if (pendingAction === 'live') {
                    setTimeout(() => void startLiveCall(), 50);
                  } else if (pendingAction === 'note') {
                    setTimeout(() => void startVoiceCapture(), 50);
                  }
                  setPendingAction(null);
                }}
                className="rounded-md bg-[#D6C19A] px-3 py-1.5 font-semibold text-[#17243A] cursor-pointer"
              >
                Allow Voice Access
              </button>
              <button
                type="button"
                onClick={() => {
                  setMicConsentOpen(false);
                  setPendingAction(null);
                }}
                className="rounded-md border border-white/15 px-3 py-1.5 text-[#B8AA96] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {stageMode === 'orb' ? (
          /* NATURAL ORGANIC VOICE ORB STAGE */
          <div className="flex-1 flex flex-col items-center justify-between px-6 py-8 text-center overflow-y-auto">
            <div className="text-xs tracking-[0.18em] uppercase text-[#D6C19A]">
              {liveStatus === 'connected'
                ? 'Live Concierge Session'
                : liveStatus === 'reconnecting'
                ? 'Reconnecting Voice Channel'
                : 'Swapno Kutheir · স্বপ্নকুঠির Voice Stylist'}
            </div>

            {/* Interactive Acoustic Fluid Orb */}
            <div className="flex flex-col items-center justify-center my-auto space-y-5">
              <button
                type="button"
                onClick={() => {
                  if (liveSpeakingModel || speaking) {
                    stopAudio();
                    stopQueuedOutputAudio();
                  } else if (liveStatus === 'idle' || liveStatus === 'error') {
                    void startLiveCall();
                  } else if (liveStatus === 'connected') {
                    setLiveMuted((v) => !v);
                  }
                }}
                aria-label="LIZA Interactive Voice Bubble"
                className="relative inline-flex items-center justify-center rounded-full focus:outline-none cursor-pointer transition-transform active:scale-95"
              >
                {isMicActive && (
                  <>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-2 rounded-full border border-[#D6C19A]/45 bg-[#D6C19A]/[0.04] sk-listening-pulse"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-4 rounded-full border border-[#F7F5F0]/25 sk-listening-pulse-delayed"
                    />
                  </>
                )}
                <LizaVoiceOrb state={orbState} analyser={activeAnalyser} size={220} />
              </button>

              <div className="space-y-2.5 max-w-sm flex flex-col items-center">
                {isVoiceProcessing && (
                  <div
                    aria-label="Real-time voice audio wave"
                    className="inline-flex items-center justify-center rounded-md border border-white/15 bg-[#0F1A2C]/90 px-4 py-1.5"
                  >
                    <LizaAudioWave
                      state={waveState}
                      analyser={activeAnalyser}
                      barCount={22}
                      width={154}
                      height={22}
                    />
                  </div>
                )}
                <p className="text-xs font-medium tracking-wide text-[#D6C19A]">{orbStateCopy}</p>
                {liveError ? (
                  <div className="rounded-md border border-[#C75B55]/60 bg-[#C75B55]/15 px-3 py-2 text-xs text-[#F7F5F0]">
                    {liveError}
                  </div>
                ) : (
                  <p className="text-sm leading-relaxed text-[#F7F5F0]/90 line-clamp-4">
                    {captionDisplay}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-3 max-w-sm">
              {quickPrompts.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => {
                    setStageMode('thread');
                    void sendMessage(qp.prompt);
                  }}
                  className="rounded-md border border-[#D6C19A]/35 bg-[#0F1A2C] px-2.5 py-1.5 text-[11px] text-[#F7F5F0] hover:border-[#D6C19A] hover:text-[#D6C19A] transition-colors cursor-pointer"
                >
                  {qp.label}
                </button>
              ))}
            </div>

            {/* Clean Circular Tactile Voice Action Dock */}
            <div className="flex items-center justify-center gap-3 pt-4">
              {liveStatus === 'connected' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setLiveMuted((v) => !v)}
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                      liveMuted
                        ? 'border-[#C75B55] bg-[#C75B55]/20 text-[#F7F5F0]'
                        : 'border-white/15 bg-[#0F1A2C] text-[#F7F5F0] hover:border-[#D6C19A]'
                    }`}
                    title={liveMuted ? 'Unmute microphone' : 'Mute microphone'}
                  >
                    {liveMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5 text-[#D6C19A]" />}
                  </button>
                  {(liveSpeakingModel || speaking) && (
                    <button
                      type="button"
                      onClick={() => {
                        stopAudio();
                        stopQueuedOutputAudio();
                      }}
                      className="rounded-full border border-white/15 bg-[#0F1A2C] px-4 py-2.5 text-xs font-medium text-[#F7F5F0] hover:border-[#D6C19A] cursor-pointer"
                    >
                      Interrupt
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={endLiveCall}
                    className="inline-flex h-12 items-center gap-2 rounded-full bg-[#C75B55] px-5 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                  >
                    <PhoneOff className="h-4 w-4" /> End Voice
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void startLiveCall()}
                    disabled={liveStatus === 'connecting' || liveStatus === 'reconnecting'}
                    className="inline-flex h-12 items-center gap-2 rounded-full bg-[#D6C19A] px-5 text-xs font-semibold text-[#17243A] hover:bg-[#F7F5F0] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <PhoneCall className="h-4 w-4" />
                    {liveStatus === 'connecting'
                      ? 'Connecting...'
                      : liveStatus === 'reconnecting'
                      ? 'Reconnecting...'
                      : liveStatus === 'error' || backupAgentActive
                      ? 'Retry Live Voice'
                      : 'Start Natural Voice'}
                  </button>
                  {backupAgentActive && (
                    <button
                      type="button"
                      onClick={() => (recording ? stopVoiceCapture() : void startVoiceCapture())}
                      className="inline-flex h-12 items-center gap-2 rounded-full border border-[#32856A]/60 bg-[#32856A]/20 px-4 text-xs font-semibold text-[#F7F5F0] hover:bg-[#32856A]/35 cursor-pointer"
                    >
                      <Mic className="h-4 w-4 text-[#D6C19A]" />
                      {recording ? 'Stop & Send' : 'Backup Voice'}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          /* MESSAGE THREAD VIEW WITH COMPACT LIVE ORB HEADER */
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between border-b border-white/10 bg-[#0F1A2C]/80 px-5 py-2.5 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative inline-flex items-center justify-center shrink-0">
                  {isMicActive && (
                    <>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-1 rounded-full border border-[#D6C19A]/55 sk-listening-pulse"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-2 rounded-full border border-[#F7F5F0]/25 sk-listening-pulse-delayed"
                      />
                    </>
                  )}
                  <LizaVoiceOrb state={orbState} analyser={activeAnalyser} size={42} />
                </div>
                <div className="text-xs min-w-0">
                  <div className="font-medium text-[#F7F5F0]">LIZA Live Concierge</div>
                  {isVoiceProcessing ? (
                    <div className="mt-0.5 flex items-center gap-2">
                      <LizaAudioWave
                        state={waveState}
                        analyser={activeAnalyser}
                        barCount={14}
                        width={68}
                        height={16}
                      />
                      <span className="truncate text-[11px] text-[#D6C19A]">{orbStateCopy}</span>
                    </div>
                  ) : (
                    <div className="truncate text-[11px] text-[#B8AA96]">{orbStateCopy}</div>
                  )}
                </div>
              </div>
              {liveStatus === 'connected' ? (
                <button
                  type="button"
                  onClick={endLiveCall}
                  className="shrink-0 rounded bg-[#C75B55] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                >
                  End Voice
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startLiveCall()}
                  disabled={liveStatus === 'connecting' || liveStatus === 'reconnecting'}
                  className="shrink-0 rounded bg-[#D6C19A] px-2.5 py-1 text-[11px] font-semibold text-[#17243A] cursor-pointer disabled:opacity-60"
                >
                  {liveStatus === 'connecting'
                    ? 'Connecting...'
                    : liveStatus === 'reconnecting'
                    ? 'Reconnecting...'
                    : 'Live Voice'}
                </button>
              )}
            </div>

            {liveError && (
              <div className="mx-5 mt-3 rounded-md border border-[#C75B55]/60 bg-[#C75B55]/15 px-3 py-2 text-xs text-[#F7F5F0]">
                {liveError}
              </div>
            )}

            {backupAgentActive && !liveError && (
              <div className="mx-5 mt-3 rounded-md border border-[#32856A]/55 bg-[#32856A]/15 px-3 py-2 text-[11px] text-[#F7F5F0] flex items-center justify-between gap-2">
                <span>
                  {voiceLang === 'bn'
                    ? 'লিজা ব্যাকআপ সেলস প্রতিনিধি সক্রিয় (রিয়েল-টাইম ক্যাটালগ ও ভয়েস নোট)'
                    : 'LIZA Backup Sales Agent Active (Live Catalog + Voice Note + TTS)'}
                </span>
              </div>
            )}

            <div className="px-5 pt-3 flex flex-wrap gap-1.5">
              {quickPrompts.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => void sendMessage(qp.prompt)}
                  className="rounded border border-white/15 bg-[#0F1A2C] px-2.5 py-1 text-[11px] text-[#D6C19A] hover:border-[#D6C19A] transition-colors cursor-pointer"
                >
                  {qp.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-lg px-4 py-3 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#D6C19A] text-[#17243A] font-medium'
                        : 'border border-white/15 bg-[#0F1A2C] text-[#F7F5F0]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.text}</p>
                    {m.suggestedProducts && m.suggestedProducts.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/15 pt-2">
                        {m.suggestedProducts.map((prod, pidx) => (
                          <button
                            key={prod.slug || prod.sku || pidx}
                            type="button"
                            onClick={() => {
                              if (prod.slug) {
                                onOpenProductSlug(prod.slug);
                                onClose();
                              }
                            }}
                            disabled={!prod.slug}
                            className="inline-flex items-center gap-1.5 rounded border border-[#D6C19A]/45 bg-[#17243A] px-2.5 py-1 text-left text-[11px] text-[#F7F5F0] hover:border-[#D6C19A] hover:text-[#D6C19A] transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <span className="max-w-[140px] truncate">{voiceLang === 'bn' && prod.name_bn ? prod.name_bn : prod.name}</span>
                            <span className="font-mono-tabular text-[#D6C19A]">· BDT {Number(prod.price_bdt || 0).toLocaleString()}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {m.toolsUsed && m.toolsUsed.length > 0 && (
                      <p className="mt-2 text-[11px] font-mono-tabular text-[#D6C19A]">
                        Verified via: {m.toolsUsed.join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              ))}
              {(loading || transcribing || speaking) && (
                <div className="flex items-start">
                  <div className="inline-flex items-center gap-3 rounded-lg border border-white/15 bg-[#0F1A2C] px-3.5 py-2.5 text-xs text-[#D6C19A]">
                    <LizaAudioWave
                      state={waveState}
                      analyser={activeAnalyser}
                      barCount={16}
                      width={86}
                      height={18}
                    />
                    <span>
                      {transcribing
                        ? voiceLang === 'bn'
                          ? 'ভয়েস প্রসেস হচ্ছে...'
                          : 'Processing voice input...'
                        : speaking
                        ? voiceLang === 'bn'
                          ? 'লিজা ভয়েস শোনাচ্ছে...'
                          : 'Playing voice response...'
                        : voiceLang === 'bn'
                        ? 'কালেকশন ও মাপ দেখা হচ্ছে...'
                        : 'Checking collection & styling notes...'}
                    </span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>
        )}

        {/* Real-time Voice Note Capture & Processing Strip */}
        {(recording || transcribing) && (
          <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-[#0F1A2C] px-4 py-2 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <LizaAudioWave
                state={transcribing ? 'transcribing' : 'listening'}
                analyser={activeAnalyser}
                barCount={18}
                width={98}
                height={20}
              />
              <span className="truncate text-[#F7F5F0]">
                {transcribing
                  ? voiceLang === 'bn'
                    ? 'ভয়েস প্রসেস হচ্ছে...'
                    : 'Processing voice...'
                  : voiceLang === 'bn'
                  ? 'ভয়েস শোনা হচ্ছে — থামাতে ট্যাপ করুন'
                  : 'Listening — tap mic to send'}
              </span>
            </div>
            {recording && (
              <button
                type="button"
                onClick={stopVoiceCapture}
                className="shrink-0 rounded border border-[#C75B55]/60 bg-[#C75B55]/20 px-2.5 py-1 text-[11px] font-medium text-[#F7F5F0] hover:bg-[#C75B55] cursor-pointer"
              >
                Stop &amp; Send
              </button>
            )}
          </div>
        )}

        {/* Persistent Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="border-t border-white/15 bg-[#0F1A2C] p-3 flex items-center gap-2"
        >
          <button
            type="button"
            onClick={recording ? stopVoiceCapture : startVoiceCapture}
            disabled={liveStatus === 'connected' || liveStatus === 'reconnecting' || transcribing}
            className={`relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
              recording
                ? 'border-[#D6C19A] bg-[#C75B55] text-white'
                : 'border-white/15 bg-[#17243A] text-[#F7F5F0] hover:border-[#D6C19A]'
            } disabled:opacity-40`}
            aria-label={recording ? 'Stop voice note' : 'Record voice note'}
          >
            {recording && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-1 rounded-lg border border-[#D6C19A]/60 sk-listening-pulse"
              />
            )}
            {recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.placeholder}
            className="flex-1 rounded-md border border-white/15 bg-[#17243A] px-3 py-2.5 text-sm text-[#F7F5F0] placeholder:text-[#B8AA96]/75 focus:border-[#D6C19A] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-[#D6C19A] text-[#17243A] hover:bg-[#F7F5F0] disabled:opacity-40 cursor-pointer"
            aria-label="Send message to LIZA"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </aside>
    </div>
  );
}
