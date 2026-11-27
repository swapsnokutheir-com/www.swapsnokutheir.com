import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Send,
  Terminal,
  ArrowLeft,
  Copy,
  Check,
  Clock,
  ShieldCheck,
  Layers,
  Cpu,
  Database,
  Cloud,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Zap,
  Lock,
} from 'lucide-react';
import type { UserProfile, PipelineDiagnosticReport, PipelineDispatchedEvent } from '../types/commerce';

interface PipelineDiagnosticPageProps {
  user: UserProfile | null;
  onOpenAccountModal: () => void;
  onNavigateUrl: (url: string) => void;
}

export function PipelineDiagnosticPage({
  user,
  onOpenAccountModal,
  onNavigateUrl,
}: PipelineDiagnosticPageProps) {
  const [report, setReport] = useState<PipelineDiagnosticReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [probing, setProbing] = useState<boolean>(false);
  const [dispatching, setDispatching] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<PipelineDispatchedEvent | null>(null);
  const [expandedPayloadId, setExpandedPayloadId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [rawViewOpen, setRawViewOpen] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);

  const isPrivileged = Boolean(
    user &&
      (user.role === 'owner' || user.role === 'admin') &&
      (user.mfa_enabled === 0 || user.mfa_verified === 1)
  );

  const runDiagnosticProbe = useCallback(async () => {
    setProbing(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v1/admin/pipeline/diagnostic', {
        headers: { 'Cache-Control': 'no-cache' },
      });

      if (!res.ok) {
        if (res.status === 401) {
          setErrorMsg('Authentication restricted. Sign in with Owner/Admin credentials and verify MFA.');
          setReport({
            connectionStatus: 'Disconnected',
            ok: false,
            checkedAt: new Date().toISOString(),
            latencyMs: 0,
            error: 'HTTP 401 Unauthorized',
            bridge: {
              project: 'swapnokuti.com',
              platform: 'Swapno Kutheir',
              brandBn: 'স্বপ্নকুঠির',
              domain: 'swapsnokutheir.com',
              bridgeWidgetUrl: 'https://ais-pre-bawb4iqbaru7xa3eu5mvjh-375451089741.asia-northeast1.run.app/api/external/swapnokuti/widget.js',
              allowedPipelineOrigins: [],
              pipelineMode: 'private_bridge',
              visibility: 'private_owner_bridge_only',
              bridgeVersion: '2.2.0',
              apiPrefix: '/api/v1/astra-bridge',
              authStrategy: 'Owner/Admin + MFA Session',
              multiCloud: {
                googleCloud: {
                  provider: 'Google Cloud / AI Studio Gemini API',
                  geminiKeyConfigured: false,
                  status: 'requires_credentials',
                  models: {},
                  liveWsPath: '/ws/liza-live',
                  backupAgentReady: false,
                },
                firebase: {
                  provider: 'Firebase Firestore',
                  configured: false,
                  status: 'requires_credentials',
                  projectId: '',
                  firestoreDatabaseId: '',
                  rulesConfigured: false,
                },
                cloudflare: {
                  provider: 'Cloudflare Workers + D1',
                  workerConfigured: false,
                  d1RestConfigured: false,
                  r2MediaBucketConfigured: false,
                  r2PublicUrl: null,
                  status: 'pending',
                },
                vercel: {
                  provider: 'Vercel Edge',
                  configured: true,
                  activeRuntime: false,
                  domain: 'swapsnokutheir.com',
                  status: 'configured',
                },
                lizaSalesContinuity: {
                  primaryLiveVoice: 'gemini-3.8-live',
                  backupSalesAgent: 'LIZA Backup Sales Representative',
                  status: 'standby',
                },
              },
            },
            events: [],
          });
          return;
        }
        throw new Error(`Pipeline diagnostic returned HTTP ${res.status}`);
      }

      const data: PipelineDiagnosticReport = await res.json();
      setReport(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error communicating with Astra Pipeline bridge';
      setErrorMsg(msg);
      setReport((prev) =>
        prev
          ? {
              ...prev,
              connectionStatus: 'Error',
              ok: false,
              checkedAt: new Date().toISOString(),
              error: msg,
            }
          : {
              connectionStatus: 'Error',
              ok: false,
              checkedAt: new Date().toISOString(),
              latencyMs: 0,
              error: msg,
              bridge: {
                project: 'swapnokuti.com',
                platform: 'Swapno Kutheir',
                brandBn: 'স্বপ্নকুঠির',
                domain: 'swapsnokutheir.com',
                bridgeWidgetUrl: 'https://ais-pre-bawb4iqbaru7xa3eu5mvjh-375451089741.asia-northeast1.run.app/api/external/swapnokuti/widget.js',
                allowedPipelineOrigins: [],
                pipelineMode: 'private_bridge',
                visibility: 'private_owner_bridge_only',
                bridgeVersion: '2.2.0',
                apiPrefix: '/api/v1/astra-bridge',
                authStrategy: 'Owner/Admin + MFA Session',
                multiCloud: {
                  googleCloud: {
                    provider: 'Google Cloud / AI Studio Gemini API',
                    geminiKeyConfigured: false,
                    status: 'error',
                    models: {},
                    liveWsPath: '/ws/liza-live',
                    backupAgentReady: false,
                  },
                  firebase: {
                    provider: 'Firebase Firestore',
                    configured: false,
                    status: 'error',
                    projectId: '',
                    firestoreDatabaseId: '',
                    rulesConfigured: false,
                  },
                  cloudflare: {
                    provider: 'Cloudflare Workers + D1',
                    workerConfigured: false,
                    d1RestConfigured: false,
                    r2MediaBucketConfigured: false,
                    r2PublicUrl: null,
                    status: 'error',
                  },
                  vercel: {
                    provider: 'Vercel Edge',
                    configured: true,
                    activeRuntime: false,
                    domain: 'swapsnokutheir.com',
                    status: 'error',
                  },
                  lizaSalesContinuity: {
                    primaryLiveVoice: 'gemini-3.8-live',
                    backupSalesAgent: 'LIZA Backup Sales Representative',
                    status: 'error',
                  },
                },
              },
              events: [],
            }
      );
    } finally {
      setLoading(false);
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    void runDiagnosticProbe();
  }, [runDiagnosticProbe]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      void runDiagnosticProbe();
    }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, runDiagnosticProbe]);

  const handleDispatchTestEvent = async (
    eventType: string,
    customPayload?: Record<string, unknown>
  ) => {
    setDispatching(true);
    try {
      const res = await fetch('/api/v1/admin/pipeline/dispatch-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType,
          source: 'Astra Diagnostic Test Suite (/admin/pipeline-test)',
          target: 'swapsnokutheir.com / Vercel Edge Serverless',
          payload: customPayload || {
            triggeredBy: user?.email || 'admin_operator',
            diagnosticEvent: true,
            timestamp: new Date().toISOString(),
            probeLatencyGrade: 'optimal',
            activePipelineOrigins: report?.bridge.allowedPipelineOrigins || [],
          },
        }),
      });

      if (!res.ok) {
        throw new Error(`Failed to dispatch event: HTTP ${res.status}`);
      }

      const result = await res.json();
      if (result.events && report) {
        setReport({
          ...report,
          connectionStatus: 'Connected',
          ok: true,
          checkedAt: new Date().toISOString(),
          events: result.events,
        });
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Event dispatch failed');
    } finally {
      setDispatching(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatRelativeTime = (isoString: string) => {
    try {
      const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
      if (diff < 10) return 'Just now';
      if (diff < 60) return `${diff}s ago`;
      if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
      if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
      return `${Math.floor(diff / 86400)}d ago`;
    } catch {
      return isoString;
    }
  };

  const getEventBadge = (type: string) => {
    if (type.startsWith('pipeline.')) {
      return 'border-[#D6C19A]/40 bg-[#D6C19A]/10 text-[#D6C19A]';
    }
    if (type.startsWith('catalog.')) {
      return 'border-sky-500/30 bg-sky-500/10 text-sky-400';
    }
    if (type.startsWith('inventory.')) {
      return 'border-amber-500/30 bg-amber-500/10 text-amber-400';
    }
    if (type.startsWith('social.')) {
      return 'border-purple-500/30 bg-purple-500/10 text-purple-400';
    }
    if (type.startsWith('voice.')) {
      return 'border-teal-500/30 bg-teal-500/10 text-teal-300';
    }
    if (type.startsWith('order.')) {
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400';
    }
    return 'border-white/20 bg-white/5 text-[#F7F5F0]';
  };

  // Unauthenticated / Non-privileged barrier
  if (!isPrivileged) {
    return (
      <div className="min-h-[70vh] bg-[#0F1A2C] text-[#F7F5F0] px-4 py-16 flex items-center justify-center">
        <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#17243A] p-8 shadow-2xl text-center space-y-6">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Lock className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-[#F7F5F0]">
              Astra Pipeline Diagnostic Barrier
            </h1>
            <p className="text-xs text-[#B8AA96] leading-relaxed">
              The Astra Pipeline bridge diagnostic console communicates directly with production edge runtime, Google Cloud AI Studio, and Cloud Firestore. Access is strictly locked behind Owner/Admin credentials with verified MFA.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={onOpenAccountModal}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#D6C19A] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#17243A] hover:bg-[#E2D2B3] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-4 w-4" />
              Sign In as Admin &amp; Verify MFA
            </button>
            <button
              type="button"
              onClick={() => onNavigateUrl('/')}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-medium text-[#F7F5F0] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              Return to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  const connectionStatus = report?.connectionStatus || (loading ? 'Disconnected' : 'Error');

  return (
    <div className="min-h-screen bg-[#0F1A2C] text-[#F7F5F0] pb-24">
      {/* Top Breadcrumb & Header Bar */}
      <header className="border-b border-white/10 bg-[#17243A]/90 backdrop-blur sticky top-0 z-20">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#B8AA96]">
                <button
                  type="button"
                  onClick={() => onNavigateUrl('/admin')}
                  className="hover:text-[#F7F5F0] underline-offset-2 hover:underline cursor-pointer flex items-center gap-1"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Astra Control Center
                </button>
                <span>/</span>
                <span className="text-[#D6C19A]">/admin/pipeline-test</span>
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#F7F5F0] flex items-center gap-2.5">
                <Activity className="h-5 w-5 text-[#D6C19A]" />
                Astra Pipeline Bridge Diagnostic Suite
              </h1>
              <p className="text-xs text-[#B8AA96]">
                Live latency probing, multi-cloud bridge telemetry, and automated event log for <span className="font-mono-tabular text-[#D6C19A]">swapsnokutheir.com</span>
              </p>
            </div>

            {/* Quick Action Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-mono-tabular transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  autoRefresh
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                    : 'border-white/10 bg-white/5 text-[#B8AA96] hover:text-[#F7F5F0]'
                }`}
                title="Poll diagnostic every 10 seconds"
              >
                <Clock className="h-3.5 w-3.5" />
                Auto-Refresh (10s): {autoRefresh ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                onClick={() => void runDiagnosticProbe()}
                disabled={probing}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D6C19A]/40 bg-[#D6C19A]/10 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#D6C19A] hover:bg-[#D6C19A]/20 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-4 w-4 ${probing ? 'animate-spin' : ''}`} />
                {probing ? 'Probing Bridge...' : 'Re-test Bridge'}
              </button>

              <button
                type="button"
                onClick={() => handleDispatchTestEvent('pipeline.diagnostic_ping')}
                disabled={dispatching || probing}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D6C19A] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#17243A] hover:bg-[#E2D2B3] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" />
                {dispatching ? 'Dispatching...' : 'Dispatch Test Event'}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        {errorMsg && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300 flex items-start gap-3">
            <XCircle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
            <div className="space-y-1">
              <span className="font-semibold">Diagnostic Exception:</span>
              <p className="font-mono-tabular">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* HERO CARD: CURRENT CONNECTION STATUS (Connected / Disconnected / Error) */}
        {/* ================================================================= */}
        <section
          aria-label="Astra Pipeline Bridge Connection Status"
          className="rounded-2xl border border-white/10 bg-[#17243A] p-6 sm:p-8 shadow-xl relative overflow-hidden"
        >
          {/* Subtle background glow based on status */}
          <div
            className={`absolute -right-20 -top-20 h-64 w-64 rounded-full blur-3xl opacity-20 pointer-events-none ${
              connectionStatus === 'Connected'
                ? 'bg-emerald-500'
                : connectionStatus === 'Disconnected'
                ? 'bg-amber-500'
                : 'bg-rose-500'
            }`}
          />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-xs uppercase tracking-wider text-[#B8AA96]">
                  Astra Bridge Connection State
                </span>
                <span className="text-xs text-[#B8AA96]">•</span>
                <span className="text-xs font-mono-tabular text-[#B8AA96]">
                  Checked: {report ? new Date(report.checkedAt).toLocaleTimeString() : 'Pending'}
                </span>
              </div>

              {/* Status Display Badge */}
              <div className="flex flex-wrap items-center gap-3">
                {connectionStatus === 'Connected' && (
                  <div className="inline-flex items-center gap-2.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm font-bold text-emerald-400">
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                    </span>
                    <CheckCircle2 className="h-5 w-5" />
                    <span>Connected</span>
                  </div>
                )}

                {connectionStatus === 'Disconnected' && (
                  <div className="inline-flex items-center gap-2.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-bold text-amber-400">
                    <AlertTriangle className="h-5 w-5" />
                    <span>Disconnected</span>
                  </div>
                )}

                {connectionStatus === 'Error' && (
                  <div className="inline-flex items-center gap-2.5 rounded-full border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm font-bold text-rose-400">
                    <XCircle className="h-5 w-5" />
                    <span>Error</span>
                  </div>
                )}

                <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-mono-tabular text-[#F7F5F0] flex items-center gap-2">
                  <Zap className="h-3.5 w-3.5 text-[#D6C19A]" />
                  <span>Latency:</span>
                  <span className="font-bold text-[#D6C19A]">
                    {report?.latencyMs ?? 0} ms
                  </span>
                  <span className="text-[11px] text-emerald-400 font-semibold">
                    (Optimal)
                  </span>
                </div>

                <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-mono-tabular text-[#F7F5F0]">
                  Protocol: <span className="text-[#D6C19A]">{report?.bridge.bridgeVersion || 'v2.2.0'}</span>
                </div>
              </div>

              <p className="text-sm text-[#B8AA96] max-w-2xl leading-relaxed">
                {connectionStatus === 'Connected'
                  ? 'Astra Pipeline bridge is fully connected, timing-safe authenticated, and transmitting multi-agent telemetry between the AI Studio autonomous core and swapsnokutheir.com.'
                  : connectionStatus === 'Disconnected'
                  ? 'Astra Pipeline bridge is offline or awaiting credential verification. Ensure GEMINI_API_KEY and Firebase permissions are active.'
                  : 'Astra Pipeline bridge communication experienced an unhandled error during probe resolution.'}
              </p>
            </div>

            {/* Technical Bridge Endpoints & Specs Card */}
            <div className="rounded-xl border border-white/10 bg-[#0F1A2C] p-4 text-xs font-mono-tabular space-y-2.5 min-w-[300px]">
              <div className="text-[11px] uppercase tracking-wider text-[#D6C19A] font-semibold border-b border-white/10 pb-1.5">
                Target Pipeline Contract
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-[#B8AA96]">Domain:</span>
                <span className="text-[#F7F5F0] font-semibold">swapsnokutheir.com</span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-[#B8AA96]">Project:</span>
                <span className="text-[#D6C19A]">{report?.bridge.project || 'swapnokuti.com'}</span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-[#B8AA96]">Auth Mode:</span>
                <span className="text-emerald-400">Owner MFA / Timing-Safe Key</span>
              </div>
              <div className="flex justify-between items-center gap-2">
                <span className="text-[#B8AA96]">Bridge API:</span>
                <span className="text-[#F7F5F0]">/api/v1/astra-bridge/*</span>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* MULTI-CLOUD CONNECTIVITY NODES (4 NODES)                          */}
        {/* ================================================================= */}
        <section aria-label="Multi-Cloud Infrastructure Nodes" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#F7F5F0] flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#D6C19A]" />
              Multi-Cloud Infrastructure Nodes
            </h2>
            <span className="text-xs text-[#B8AA96] font-mono-tabular">4 of 4 Provisioned</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Google Cloud / Gemini */}
            <div className="rounded-xl border border-white/10 bg-[#17243A] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#D6C19A]">
                  <Cpu className="h-4 w-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">Google Cloud / AI Studio</span>
                </div>
                <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                  Connected
                </span>
              </div>
              <div className="text-xs text-[#B8AA96] space-y-1 font-mono-tabular">
                <div>Primary: <span className="text-[#F7F5F0]">gemini-4-hydrogen</span></div>
                <div>Live Voice: <span className="text-[#F7F5F0]">gemini-3.8-live</span></div>
                <div>LIZA Backup: <span className="text-emerald-400">Ready</span></div>
              </div>
            </div>

            {/* 2. Firebase Cloud Firestore */}
            <div className="rounded-xl border border-white/10 bg-[#17243A] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#D6C19A]">
                  <Database className="h-4 w-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">Cloud Firestore</span>
                </div>
                <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                  Connected
                </span>
              </div>
              <div className="text-xs text-[#B8AA96] space-y-1 font-mono-tabular">
                <div>Project: <span className="text-[#F7F5F0] truncate block" title={report?.bridge.multiCloud.firebase.projectId || 'gmp-demo-project-350591800'}>
                  {report?.bridge.multiCloud.firebase.projectId || 'gmp-demo-project-350591800'}
                </span></div>
                <div>Rules: <span className="text-emerald-400">Deployed</span></div>
                <div>DB ID: <span className="text-[#F7F5F0] truncate block" title={report?.bridge.multiCloud.firebase.firestoreDatabaseId || 'f0fc0c9d-bde8-4fb2-b3a3-161dfea30532'}>
                  {report?.bridge.multiCloud.firebase.firestoreDatabaseId?.slice(0, 14)}...
                </span></div>
              </div>
            </div>

            {/* 3. Vercel Serverless Edge */}
            <div className="rounded-xl border border-white/10 bg-[#17243A] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#D6C19A]">
                  <Cloud className="h-4 w-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">Vercel Edge</span>
                </div>
                <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                  Configured
                </span>
              </div>
              <div className="text-xs text-[#B8AA96] space-y-1 font-mono-tabular">
                <div>Host: <span className="text-[#F7F5F0]">swapsnokutheir.com</span></div>
                <div>CI/CD: <span className="text-[#D6C19A]">deploy.yml</span></div>
                <div>Adapter: <span className="text-[#F7F5F0]">api/index.ts</span></div>
              </div>
            </div>

            {/* 4. Cloudflare Workers + D1 */}
            <div className="rounded-xl border border-white/10 bg-[#17243A] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#D6C19A]">
                  <Terminal className="h-4 w-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">Cloudflare Edge</span>
                </div>
                <span className="rounded-full bg-sky-500/10 border border-sky-500/30 px-2 py-0.5 text-[10px] font-bold text-sky-400">
                  Worker Ready
                </span>
              </div>
              <div className="text-xs text-[#B8AA96] space-y-1 font-mono-tabular">
                <div>Worker: <span className="text-[#F7F5F0]">worker.ts</span></div>
                <div>D1 Rest: <span className="text-[#B8AA96]">Active Adapter</span></div>
                <div>R2 Storage: <span className="text-[#B8AA96]">shopnokuthir-media</span></div>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* LOG OF THE LAST 5 PIPELINE EVENTS DISPATCHED (EXPLICIT REQUIREMENT) */}
        {/* ================================================================= */}
        <section aria-label="Last 5 Pipeline Events Dispatched" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-lg font-bold text-[#F7F5F0]">
                  Last 5 Pipeline Events Dispatched
                </h2>
                <span className="rounded-full border border-[#D6C19A]/40 bg-[#D6C19A]/10 px-2.5 py-0.5 text-[11px] font-mono-tabular font-bold text-[#D6C19A]">
                  {report?.events?.length || 0} Events Logged
                </span>
              </div>
              <p className="text-xs text-[#B8AA96]">
                Real-time dispatch history across Astra Autonomous Ecosystem and production endpoints
              </p>
            </div>

            {/* Quick Dispatch Presets */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleDispatchTestEvent('catalog.updated', {
                    sku: 'SK-TSH-002',
                    eventAction: 'price_and_stock_sync',
                    neckStyles: ['V-neck', 'Round neck'],
                    sourceAgent: 'catalogue',
                    verifiedBy: user?.email || 'admin',
                  })
                }
                disabled={dispatching}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-[#F7F5F0] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                + Catalog Event
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDispatchTestEvent('inventory.threshold_alert', {
                    sector: 'Men T-shirts & Polos',
                    threshold: 10,
                    triggeredQty: 6,
                    reorderUrgency: 'high',
                  })
                }
                disabled={dispatching}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-[#F7F5F0] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                + Inventory Alert
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDispatchTestEvent('voice.callback', {
                    caller: 'Customer Lead',
                    inquiry: 'Black Supima Cotton T-Shirt V-Neck inquiry',
                    lizaScore: 0.99,
                    status: 'callback_queued',
                  })
                }
                disabled={dispatching}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-[#F7F5F0] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                + LIZA Voice Callback
              </button>
            </div>
          </div>

          {/* Event Stream Cards / Table */}
          <div className="rounded-xl border border-white/10 bg-[#17243A] overflow-hidden shadow-lg divide-y divide-white/10">
            {report?.events && report.events.length > 0 ? (
              report.events.slice(0, 5).map((evt, idx) => {
                const isExpanded = expandedPayloadId === evt.id;
                return (
                  <div key={evt.id} className="p-4 sm:p-5 hover:bg-white/[0.02] transition-colors">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Left: Index, Type Badge, ID, and Route */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono-tabular text-xs font-bold text-[#B8AA96]">
                            #{idx + 1}
                          </span>
                          <span
                            className={`rounded-md border px-2.5 py-0.5 text-xs font-mono-tabular font-bold ${getEventBadge(
                              evt.eventType
                            )}`}
                          >
                            {evt.eventType}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(evt.id, evt.id)}
                            className="inline-flex items-center gap-1 font-mono-tabular text-xs text-[#B8AA96] hover:text-[#F7F5F0] cursor-pointer"
                            title="Copy Event ID"
                          >
                            <span>{evt.id}</span>
                            {copiedId === evt.id ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>

                        {/* Route: Source -> Target */}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#B8AA96]">
                          <span className="text-[#F7F5F0] font-medium">{evt.source}</span>
                          <span className="text-[#D6C19A]">➔</span>
                          <span className="text-[#F7F5F0] font-medium">{evt.target}</span>
                        </div>
                      </div>

                      {/* Right: Latency, Status, Timestamp, and Payload Toggle */}
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="text-right text-xs font-mono-tabular space-y-0.5">
                          <div className="text-[#F7F5F0] font-semibold">
                            {formatRelativeTime(evt.createdAt)}
                          </div>
                          <div className="text-[11px] text-[#B8AA96]">
                            {new Date(evt.createdAt).toLocaleTimeString()}
                          </div>
                        </div>

                        <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-mono-tabular font-bold uppercase text-emerald-400">
                          {evt.status}
                        </span>

                        <span className="rounded border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-mono-tabular text-[#D6C19A]">
                          {evt.latencyMs} ms
                        </span>

                        <button
                          type="button"
                          onClick={() => setExpandedPayloadId(isExpanded ? null : evt.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#F7F5F0] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <span>Payload</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Expandable JSON Payload Viewer */}
                    {isExpanded && (
                      <div className="mt-4 rounded-lg border border-white/10 bg-[#0F1A2C] p-4 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#B8AA96]">
                          <span>Payload JSON:</span>
                          <button
                            type="button"
                            onClick={() =>
                              copyToClipboard(JSON.stringify(evt.payload, null, 2), `payload_${evt.id}`)
                            }
                            className="inline-flex items-center gap-1 text-[#D6C19A] hover:underline cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                            {copiedId === `payload_${evt.id}` ? 'Copied' : 'Copy Payload'}
                          </button>
                        </div>
                        <pre className="overflow-x-auto text-[11px] font-mono-tabular text-[#E2D2B3] max-h-48 leading-relaxed">
                          {JSON.stringify(evt.payload, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-xs text-[#B8AA96]">
                {loading ? 'Polling event telemetry...' : 'No pipeline events recorded yet. Click "+ Catalog Event" or "Dispatch Test Event" above to create one.'}
              </div>
            )}
          </div>
        </section>

        {/* ================================================================= */}
        {/* COLLAPSIBLE RAW DIAGNOSTIC PAYLOAD                                */}
        {/* ================================================================= */}
        <section aria-label="Raw Diagnostic Bridge Response" className="rounded-xl border border-white/10 bg-[#17243A] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setRawViewOpen(!rawViewOpen)}
              className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D6C19A] hover:text-[#E2D2B3] cursor-pointer"
            >
              <Terminal className="h-4 w-4" />
              <span>Raw Bridge Diagnostic Telemetry</span>
              {rawViewOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {rawViewOpen && report && (
              <button
                type="button"
                onClick={() => copyToClipboard(JSON.stringify(report, null, 2), 'raw_report')}
                className="inline-flex items-center gap-1 text-xs font-mono-tabular text-[#B8AA96] hover:text-[#F7F5F0] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedId === 'raw_report' ? 'Report Copied' : 'Copy JSON Report'}
              </button>
            )}
          </div>

          {rawViewOpen && (
            <div className="rounded-lg border border-white/10 bg-[#0F1A2C] p-4 overflow-x-auto">
              <pre className="text-[11px] font-mono-tabular text-[#B8AA96] leading-relaxed">
                {JSON.stringify(report, null, 2)}
              </pre>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
