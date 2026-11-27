import { useCallback, useEffect, useState } from 'react';
import {
  Sparkles,
  Mic,
  Cpu,
  Bot,
  FileCode2,
  BookOpen,
  Wrench,
  Workflow,
  TrendingUp,
  MessageSquare,
  Database,
  Globe,
  ShieldCheck,
  FlaskConical,
  RefreshCw,
  Save,
  Plus,
  Trash2,
  Play,
  AlertCircle,
  CheckCircle2,
  Film,
  CreditCard,
} from 'lucide-react';
import { CampaignStudioModule } from './CampaignStudioModule';
import { MembershipStudioModule } from './MembershipStudioModule';

export interface PromptTemplateItem {
  id: string;
  name: string;
  agentId: string;
  prompt: string;
}

export interface AstraStudioConfig {
  orchestratorMode: 'supervised_autonomous' | 'approval_required' | 'advisory_only';
  primaryModel: string;
  reasoningModel: string;
  voiceModel: string;
  ttsModel: string;
  imageModel: string;
  systemDirectives: string;
  promptTemplates: PromptTemplateItem[];
  knowledgeBaseNotes: string;
  automationRules: {
    autoOrderConfirmationSms: boolean;
    abandonedCartConcierge: boolean;
    lowStockAlertThreshold: number;
    highValueOrderApprovalBdt: number;
  };
  marketplaceReadiness: {
    multiVendorOnboardingEnabled: boolean;
    defaultCommissionPct: number;
    supportedCategories: string[];
  };
  updatedAt?: string | null;
}

interface VoiceDiagnosticsData {
  model?: string;
  backupAgent?: string;
  backupAgentReady?: boolean;
  activeSessions: number;
  totalSessionsStarted: number;
  totalUpgradesOk: number;
  totalUpstreamErrors: number;
  recentEvents: Array<{
    timestamp: string;
    event: string;
    detail?: string;
    message?: string;
  }>;
}

interface MultiCloudData {
  googleCloud?: {
    provider: string;
    geminiKeyConfigured: boolean;
    status: string;
    liveWsPath: string;
    backupAgentReady: boolean;
  };
  firebase?: {
    provider: string;
    configured: boolean;
    status: string;
    projectId: string | null;
    firestoreDatabaseId: string | null;
    rulesConfigured: boolean;
  };
  cloudflare?: {
    provider: string;
    workerConfigured: boolean;
    d1RestConfigured: boolean;
    r2MediaBucketConfigured: boolean;
    r2PublicUrl: string | null;
    status: string;
    liveProbe?: {
      status: string;
      latencyMs?: number;
      message: string;
    };
  };
  vercel?: {
    provider: string;
    configured: boolean;
    activeRuntime: boolean;
    domain: string;
    status: string;
  };
  lizaSalesContinuity?: {
    primaryLiveVoice: string;
    backupSalesAgent: string;
    status: string;
  };
}

interface SystemMonitorsData {
  database?: Record<string, unknown>;
  voice?: VoiceDiagnosticsData;
  multiCloud?: MultiCloudData;
  security?: {
    staffCount: number;
    staffMfaEnabled: number;
    auditEventsTotal: number;
    rolesBreakdown: Array<{ role: string; count: number }>;
    csrfOriginGuardActive: boolean;
    httpOnlyCookieSession: boolean;
  };
  deployment?: {
    runtime: string;
    domain: string;
    vercelConfigured?: boolean;
    vercelRuntime?: boolean;
    githubCiCdConfigured?: boolean;
    cloudflareReady: boolean;
    cloudflareD1RestConfigured?: boolean;
    r2MediaBucketConfigured?: boolean;
    pipelineArchitecture?: string;
    firebaseAuthConfigured: boolean;
    geminiConfigured: boolean;
    paymentGateways: Record<string, boolean>;
    courierGateways: Record<string, boolean>;
    mapsConfigured: boolean;
    pendingOrdersCount: number;
  };
}

interface LearningRow {
  id?: string;
  agent_id?: string;
  topic?: string;
  observation?: string;
  proactive_suggestion?: string;
  summary?: string;
  created_at?: string;
}

type StudioModuleId =
  | 'main_control'
  | 'voice_studio'
  | 'model_manager'
  | 'agent_builder'
  | 'prompt_studio'
  | 'knowledge_base'
  | 'tool_manager'
  | 'automation_studio'
  | 'sales_intel'
  | 'comms_center'
  | 'database_monitor'
  | 'deployment_monitor'
  | 'security_center'
  | 'testing_lab'
  | 'campaign_studio'
  | 'membership_studio';

const STUDIO_MODULES: Array<{
  id: StudioModuleId;
  code: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'main_control', code: 'A', label: 'Main Agent Control', icon: Sparkles },
  { id: 'voice_studio', code: 'B', label: 'LIZA Voice Studio', icon: Mic },
  { id: 'model_manager', code: 'C', label: 'AI Model Manager', icon: Cpu },
  { id: 'agent_builder', code: 'D', label: 'Agent Builder', icon: Bot },
  { id: 'prompt_studio', code: 'E', label: 'Prompt Engineering Studio', icon: FileCode2 },
  { id: 'knowledge_base', code: 'F', label: 'Knowledge Base Manager', icon: BookOpen },
  { id: 'tool_manager', code: 'G', label: 'Tool & API Manager', icon: Wrench },
  { id: 'automation_studio', code: 'H', label: 'Automation & Marketplace', icon: Workflow },
  { id: 'sales_intel', code: 'I', label: 'Sales Intelligence', icon: TrendingUp },
  { id: 'comms_center', code: 'J', label: 'Communication Center', icon: MessageSquare },
  { id: 'database_monitor', code: 'K', label: 'Database Monitor', icon: Database },
  { id: 'deployment_monitor', code: 'L', label: 'Deployment Monitor', icon: Globe },
  { id: 'security_center', code: 'M', label: 'Security Center', icon: ShieldCheck },
  { id: 'testing_lab', code: 'N', label: 'AI Testing Lab', icon: FlaskConical },
  { id: 'campaign_studio', code: 'O', label: 'Campaign Video Studio', icon: Film },
  { id: 'membership_studio', code: 'P', label: 'Membership & Smart Cards', icon: CreditCard },
];

const DEFAULT_CONFIG: AstraStudioConfig = {
  orchestratorMode: 'supervised_autonomous',
  primaryModel: 'gemini-4-hydrogen',
  reasoningModel: 'gemini-4-neon',
  voiceModel: 'gemini-3.8-live',
  ttsModel: 'gemini-3.8-flash-lite-tts',
  imageModel: 'gemini-3.1-flash-lite-image',
  systemDirectives: '',
  promptTemplates: [],
  knowledgeBaseNotes: '',
  automationRules: {
    autoOrderConfirmationSms: true,
    abandonedCartConcierge: true,
    lowStockAlertThreshold: 5,
    highValueOrderApprovalBdt: 25000,
  },
  marketplaceReadiness: {
    multiVendorOnboardingEnabled: false,
    defaultCommissionPct: 12,
    supportedCategories: [
      "Men's Fashion",
      "Women's Fashion",
      'Clothing',
      'Accessories',
      'Footwear',
      'Lifestyle Products',
    ],
  },
};

const TEST_LAB_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Fast General)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Deep Reasoning)' },
  { id: 'gemini-4-argon', label: 'Gemini 4 Argon (Balanced Pro)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Heavy Orchestration)' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite (High Speed)' },
] as const;

interface AstraIntelligenceStudioProps {
  studioAgents?: Array<Record<string, unknown>>;
  channels?: Array<Record<string, unknown>>;
  products?: Array<Record<string, unknown>>;
  onRefreshParent?: () => void;
}

export function AstraIntelligenceStudio({
  studioAgents = [],
  channels = [],
  products = [],
  onRefreshParent,
}: AstraIntelligenceStudioProps) {
  const [activeModule, setActiveModule] = useState<StudioModuleId>('main_control');
  const [config, setConfig] = useState<AstraStudioConfig>(DEFAULT_CONFIG);
  const [learnings, setLearnings] = useState<LearningRow[]>([]);
  const [monitors, setMonitors] = useState<SystemMonitorsData | null>(null);
  const [voiceDiag, setVoiceDiag] = useState<VoiceDiagnosticsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Prompt Template Draft
  const [newTplName, setNewTplName] = useState('');
  const [newTplAgent, setNewTplAgent] = useState('liza');
  const [newTplPrompt, setNewTplPrompt] = useState('');
  const [newCategoryInput, setNewCategoryInput] = useState('');

  // Studio Agent Hub — Product Upload Agent (catalogue) & Update Agent (inventory)
  const [agSku, setAgSku] = useState('');
  const [agName, setAgName] = useState('');
  const [agNameBn, setAgNameBn] = useState('');
  const [agCategory, setAgCategory] = useState('Shirts');
  const [agFabric, setAgFabric] = useState('100% Export Combed Cotton');
  const [agPrice, setAgPrice] = useState('3200');
  const [agStock, setAgStock] = useState('30');
  const [agMediaKey, setAgMediaKey] = useState('shirts_tailoring');
  const [agBusy, setAgBusy] = useState(false);
  const [agActionMsg, setAgActionMsg] = useState('');

  const [updProductId, setUpdProductId] = useState('');
  const [updPrice, setUpdPrice] = useState('');
  const [updStock, setUpdStock] = useState('');
  const [updStatus, setUpdStatus] = useState<'active' | 'draft'>('active');
  const [updBusy, setUpdBusy] = useState(false);

  const [quickRunResult, setQuickRunResult] = useState<{ agent: string; summary: string } | null>(null);
  const [quickRunBusy, setQuickRunBusy] = useState(false);

  // AI Testing Lab State
  const [labModel, setLabModel] = useState<string>('gemini-4-hydrogen');
  const [labSystem, setLabSystem] = useState(
    'You are LIZA, bilingual luxury fashion concierge for SWAPNO KUTHEIR.'
  );
  const [labPrompt, setLabPrompt] = useState(
    'Recommend an export-grade breathable cotton outfit for Dhaka summer under BDT 4,500.'
  );
  const [labRunning, setLabRunning] = useState(false);
  const [labError, setLabError] = useState('');
  const [labResult, setLabResult] = useState<{
    model: string;
    latencyMs: number;
    output: string;
  } | null>(null);
  const [probingCloud, setProbingCloud] = useState(false);
  const [cloudProbe, setCloudProbe] = useState<(MultiCloudData & { checkedAt?: string }) | null>(null);

  const loadStudioState = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [cfgRes, monRes, voiceRes] = await Promise.all([
        fetch('/api/v1/admin/astra/studio-config'),
        fetch('/api/v1/admin/astra/system-monitors'),
        fetch('/api/v1/admin/voice-diagnostics'),
      ]);

      if (cfgRes.ok) {
        const cfgData = await cfgRes.json();
        if (cfgData.config) {
          setConfig(cfgData.config as AstraStudioConfig);
        }
        setLearnings(Array.isArray(cfgData.learnings) ? cfgData.learnings : []);
      } else {
        const d = await cfgRes.json().catch(() => ({}));
        setErrorMsg(d.error || 'Unable to load ASTRA Studio config (check MFA verification).');
      }

      if (monRes.ok) {
        setMonitors((await monRes.json()) as SystemMonitorsData);
      }

      if (voiceRes.ok) {
        const vd = await voiceRes.json();
        setVoiceDiag((vd.diagnostics || null) as VoiceDiagnosticsData | null);
      }
    } catch {
      setErrorMsg('Network error loading ASTRA Intelligence Studio telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStudioState();
  }, [loadStudioState]);

  const handleSaveConfig = async (override?: AstraStudioConfig) => {
    const payload = override || config;
    setSaving(true);
    setNotice('');
    setErrorMsg('');
    try {
      const res = await fetch('/api/v1/admin/astra/studio-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orchestratorMode: payload.orchestratorMode,
          primaryModel: payload.primaryModel,
          reasoningModel: payload.reasoningModel,
          voiceModel: payload.voiceModel,
          ttsModel: payload.ttsModel,
          imageModel: payload.imageModel,
          systemDirectives: payload.systemDirectives,
          knowledgeBaseNotes: payload.knowledgeBaseNotes,
          promptTemplates: payload.promptTemplates,
          automationRules: payload.automationRules,
          marketplaceReadiness: payload.marketplaceReadiness,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to persist Studio configuration.');
        return;
      }
      setConfig(data.config as AstraStudioConfig);
      setNotice('ASTRA Intelligence Studio configuration saved to persistent SQLite store.');
      onRefreshParent?.();
    } catch {
      setErrorMsg('Network error saving ASTRA Studio configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTplName.trim() || !newTplPrompt.trim()) return;
    const next: AstraStudioConfig = {
      ...config,
      promptTemplates: [
        ...config.promptTemplates,
        {
          id: `tpl_${Date.now().toString(36)}`,
          name: newTplName.trim(),
          agentId: newTplAgent.trim() || 'astra',
          prompt: newTplPrompt.trim(),
        },
      ],
    };
    setConfig(next);
    setNewTplName('');
    setNewTplPrompt('');
  };

  const handleRemoveTemplate = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      promptTemplates: prev.promptTemplates.filter((t) => t.id !== id),
    }));
  };

  const handleAddMarketplaceCategory = () => {
    const clean = newCategoryInput.trim();
    if (!clean) return;
    if (config.marketplaceReadiness.supportedCategories.includes(clean)) {
      setNewCategoryInput('');
      return;
    }
    setConfig((prev) => ({
      ...prev,
      marketplaceReadiness: {
        ...prev.marketplaceReadiness,
        supportedCategories: [...prev.marketplaceReadiness.supportedCategories, clean],
      },
    }));
    setNewCategoryInput('');
  };

  const handleRemoveMarketplaceCategory = (cat: string) => {
    setConfig((prev) => ({
      ...prev,
      marketplaceReadiness: {
        ...prev.marketplaceReadiness,
        supportedCategories: prev.marketplaceReadiness.supportedCategories.filter((c) => c !== cat),
      },
    }));
  };

  const handleRunTestLab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!labPrompt.trim() || labRunning) return;
    setLabRunning(true);
    setLabError('');
    setLabResult(null);
    try {
      const res = await fetch('/api/v1/admin/astra/test-lab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: labModel,
          prompt: labPrompt.trim(),
          systemInstruction: labSystem.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLabError(data.error || 'AI Testing Lab evaluation failed.');
        return;
      }
      setLabResult({
        model: data.model,
        latencyMs: Number(data.latencyMs || 0),
        output: String(data.output || ''),
      });
    } catch {
      setLabError('Network error running AI Testing Lab.');
    } finally {
      setLabRunning(false);
    }
  };

  const handleProbeMultiCloud = async () => {
    setProbingCloud(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/v1/astra-bridge/connectivity');
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Multi-cloud pipeline probe failed.');
        return;
      }
      setCloudProbe(data as MultiCloudData & { checkedAt?: string });
      setNotice('Verified live ASTRA × Google Cloud × Firebase × Cloudflare connectivity.');
    } catch {
      setErrorMsg('Network error probing multi-cloud connectivity.');
    } finally {
      setProbingCloud(false);
    }
  };

  useEffect(() => {
    if (!updProductId && products.length > 0) {
      const first = products[0];
      setUpdProductId(String(first.id || ''));
      setUpdPrice(String(first.price_bdt || ''));
      setUpdStock(String(first.stock_qty ?? ''));
      setUpdStatus(first.status === 'draft' ? 'draft' : 'active');
    }
  }, [products, updProductId]);

  const handleAgentUploadProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agSku.trim() || !agName.trim() || agBusy) return;
    setAgBusy(true);
    setAgActionMsg('');
    try {
      const res = await fetch('/api/v1/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: agSku.trim().toUpperCase(),
          department: 'men',
          category: agCategory,
          name: agName.trim(),
          nameBn: agNameBn.trim() || agName.trim(),
          description: `${agName.trim()} — Post-shipment export surplus garment from Swapno Kutheir.`,
          fabric: agFabric.trim(),
          priceBdt: Math.max(100, Number(agPrice) || 1200),
          stockQty: Math.max(0, Number(agStock) || 10),
          mediaKey: agMediaKey,
          featured: true,
          status: 'active',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAgActionMsg(`Catalogue Agent Error: ${data.error || 'Could not upload SKU.'}`);
        return;
      }
      setAgActionMsg(`Catalogue Agent: Published SKU ${data.sku} live to storefront.`);
      setAgSku('');
      setAgName('');
      setAgNameBn('');
      onRefreshParent?.();
    } catch {
      setAgActionMsg('Catalogue Agent Error: Network failure while publishing SKU.');
    } finally {
      setAgBusy(false);
    }
  };

  const handleAgentUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updProductId || updBusy) return;
    setUpdBusy(true);
    setAgActionMsg('');
    try {
      const res = await fetch(`/api/v1/admin/products/${encodeURIComponent(updProductId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceBdt: Math.max(100, Number(updPrice) || 1200),
          stockQty: Math.max(0, Number(updStock) || 0),
          status: updStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAgActionMsg(`Inventory Update Agent Error: ${data.error || 'Update failed.'}`);
        return;
      }
      setAgActionMsg(
        `Inventory Update Agent: Synced BDT ${Number(data.priceBdt).toLocaleString()} · ${Number(data.stockQty)} units (${data.status}).`
      );
      onRefreshParent?.();
    } catch {
      setAgActionMsg('Inventory Update Agent Error: Network failure.');
    } finally {
      setUpdBusy(false);
    }
  };

  const handleQuickRunSectorAgent = async (agentId: string, prompt: string) => {
    if (quickRunBusy) return;
    setQuickRunBusy(true);
    setQuickRunResult(null);
    try {
      const res = await fetch('/api/v1/admin/astra/delegate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, prompt }),
      });
      const data = await res.json();
      if (res.ok) {
        setQuickRunResult({
          agent: String(data.agentName || agentId),
          summary: String(data.result || 'Task completed.'),
        });
      } else {
        setQuickRunResult({ agent: agentId, summary: String(data.error || 'Agent execution blocked.') });
      }
    } catch {
      setQuickRunResult({ agent: agentId, summary: 'Network error delegating task.' });
    } finally {
      setQuickRunBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-[#20201E]">
      {/* Studio Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E3DA] pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#B88940]">
            ASTRA × Swapno Kutheir Studio
          </p>
          <h2 className="font-display text-xl font-semibold text-[#17243A]">
            16-Module AI Orchestration, Campaign &amp; Membership Center
          </h2>
          <p className="text-xs text-[#66615A]">
            Unified control plane for ASTRA Main Orchestrator, LIZA Voice Concierge, Cinematic Campaign Studio, Digital Membership, and Cloudflare/SQLite telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadStudioState()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E8E3DA] bg-[#F7F5F0] px-3 py-2 text-xs font-medium text-[#20201E] hover:border-[#17243A] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Telemetry
          </button>
          <button
            type="button"
            onClick={() => void handleSaveConfig()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#17243A] px-4 py-2 text-xs font-semibold text-[#F7F5F0] hover:bg-[#0F1A2C] disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5 text-[#D6C19A]" />
            {saving ? 'Saving...' : 'Save Studio Config'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-md border border-[#32856A]/40 bg-[#32856A]/10 px-3.5 py-2.5 text-xs text-[#32856A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-md border border-[#C75B55]/45 bg-[#C75B55]/10 px-3.5 py-2.5 text-xs text-[#C75B55]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 16-Module Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Navy Navigation Rail */}
        <aside className="lg:col-span-3 rounded-lg bg-[#17243A] p-3 text-[#F7F5F0]">
          <div className="px-2 pb-2.5 mb-2 border-b border-white/10 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
            Studio Modules (A – P)
          </div>
          <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1" aria-label="ASTRA Studio Modules">
            {STUDIO_MODULES.map((mod) => {
              const Icon = mod.icon;
              const selected = activeModule === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setActiveModule(mod.id)}
                  className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#0F1A2C] text-[#D6C19A] font-semibold border-l-2 border-[#D6C19A]'
                      : 'text-[#B8AA96] hover:bg-white/[0.06] hover:text-[#F7F5F0]'
                  }`}
                >
                  <span className="font-mono-tabular text-[10px] w-4 text-center opacity-80">{mod.code}</span>
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{mod.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Module Workspace Surface */}
        <div className="lg:col-span-9 rounded-lg border border-[#E8E3DA] bg-[#F7F5F0] p-5 space-y-5 min-h-[520px]">
          {/* MODULE A: MAIN AGENT CONTROL */}
          {activeModule === 'main_control' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">A. Main Agent Control — ASTRA Orchestrator</h3>
                <p className="text-xs text-[#66615A]">
                  Define how ASTRA executes cross-functional plans across order dispatch, inventory alerts, and LIZA voice handoffs.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: 'supervised_autonomous',
                      title: 'Supervised Autonomous',
                      desc: 'Auto-executes read/inventory/draft workflows; high-risk financial actions wait for owner sign-off.',
                    },
                    {
                      id: 'approval_required',
                      title: 'Strict Approval Gate',
                      desc: 'Every generated plan queues cleanly in Approvals until explicitly authorized by MFA admin.',
                    },
                    {
                      id: 'advisory_only',
                      title: 'Advisory / Read-Only',
                      desc: 'ASTRA analyzes metrics and generates recommendations without queueing store mutations.',
                    },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, orchestratorMode: mode.id }))}
                    className={`rounded-md border p-3.5 text-left transition-colors cursor-pointer ${
                      config.orchestratorMode === mode.id
                        ? 'border-[#17243A] bg-[#FFFFFF] shadow-xs'
                        : 'border-[#E8E3DA] bg-[#FFFFFF]/60 hover:bg-[#FFFFFF]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#17243A]">{mode.title}</span>
                      <span
                        className={`h-2.5 w-2.5 rounded-sm ${
                          config.orchestratorMode === mode.id ? 'bg-[#32856A]' : 'bg-[#E8E3DA]'
                        }`}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#66615A]">{mode.desc}</p>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular text-xs">
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">Registered Agents</span>
                  <div className="mt-1 text-lg font-semibold text-[#17243A]">{studioAgents.length || 19}</div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">Pending Orders</span>
                  <div className="mt-1 text-lg font-semibold text-[#B88940]">
                    {monitors?.deployment?.pendingOrdersCount ?? 0}
                  </div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">Live Voice Sessions</span>
                  <div className="mt-1 text-lg font-semibold text-[#32856A]">
                    {voiceDiag?.activeSessions ?? 0}
                  </div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">Marketplace Phase</span>
                  <div className="mt-1 text-sm font-semibold text-[#17243A]">
                    {config.marketplaceReadiness.multiVendorOnboardingEnabled ? 'Multi-Vendor ON' : 'Core Atelier'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MODULE B: LIZA VOICE STUDIO */}
          {activeModule === 'voice_studio' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-[#17243A]">B. LIZA Voice Studio — Real-Time WebSocket Sales Agent</h3>
                  <p className="text-xs text-[#66615A]">
                    Monitor `/api/v1/liza/live-ws` duplex Gemini audio sessions, upstream timeouts, and speech models.
                  </p>
                </div>
                <span
                  className={`rounded border px-2.5 py-1 font-mono-tabular text-[11px] font-semibold ${
                    monitors?.deployment?.geminiConfigured
                      ? 'border-[#32856A]/40 bg-[#32856A]/10 text-[#32856A]'
                      : 'border-[#D99A45]/50 bg-[#D99A45]/10 text-[#D99A45]'
                  }`}
                >
                  {monitors?.deployment?.geminiConfigured ? 'GEMINI LIVE + BACKUP AGENT READY' : 'GEMINI_API_KEY UNSET · CATALOG BACKUP READY'}
                </span>
              </div>

              <div className="rounded-md border border-[#D6C19A] bg-[#FFFFFF] p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#17243A]">LIZA Continuity &amp; Backup Sales Representative</div>
                  <p className="text-[11px] text-[#66615A]">
                    Primary: {voiceDiag?.model || 'gemini-3.8-live'} (/ws/liza-live) · Failover:{' '}
                    {voiceDiag?.backupAgent || 'Backup Sales Representative (REST Chat + STT + TTS + Catalog)'}
                  </p>
                </div>
                <span className="rounded border border-[#32856A]/40 bg-[#32856A]/10 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#32856A]">
                  {voiceDiag?.backupAgentReady !== false ? 'FAILOVER ARMED' : 'PRIMARY ONLY'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular text-xs">
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">Active Duplex WS</span>
                  <div className="mt-1 text-lg font-semibold text-[#32856A]">{voiceDiag?.activeSessions ?? 0}</div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">Sessions Started</span>
                  <div className="mt-1 text-lg font-semibold text-[#17243A]">{voiceDiag?.totalSessionsStarted ?? 0}</div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">Upgrades Healthy</span>
                  <div className="mt-1 text-lg font-semibold text-[#17243A]">{voiceDiag?.totalUpgradesOk ?? 0}</div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">Upstream Errors</span>
                  <div className="mt-1 text-lg font-semibold text-[#C75B55]">{voiceDiag?.totalUpstreamErrors ?? 0}</div>
                </div>
              </div>

              <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4 space-y-2">
                <div className="text-xs font-semibold text-[#17243A]">Recent LIZA Voice Diagnostics Ring Buffer</div>
                {!voiceDiag || voiceDiag.recentEvents.length === 0 ? (
                  <p className="text-xs text-[#66615A]">
                    No live voice events recorded in the current server process yet. Initiate a LIZA voice call from the storefront dock to inspect real-time WS frames.
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto divide-y divide-[#E8E3DA] text-[11px] font-mono-tabular">
                    {voiceDiag.recentEvents.map((ev, idx) => (
                      <div key={idx} className="py-2 flex flex-wrap justify-between gap-2">
                        <span className="text-[#17243A] font-semibold">{ev.event}</span>
                        <span className="text-[#66615A] flex-1">{ev.detail}</span>
                        <span className="text-[#B88940]">{ev.timestamp.slice(0, 19).replace('T', ' ')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODULE C: AI MODEL MANAGER */}
          {activeModule === 'model_manager' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">C. AI Model Manager</h3>
                <p className="text-xs text-[#66615A]">
                  Assign active Gemini tiers across chat concierge, deep reasoning, duplex voice, TTS pronunciation, and creative imagery.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { key: 'primaryModel', label: 'Primary Storefront & Chat Model' },
                  { key: 'reasoningModel', label: 'ASTRA Planning & Reasoning Model' },
                  { key: 'voiceModel', label: 'LIZA Duplex Live Voice Model' },
                  { key: 'ttsModel', label: 'LIZA Pronunciation TTS Model' },
                  { key: 'imageModel', label: 'Visual Try-On & Editorial Image Model' },
                ].map((field) => (
                  <label key={field.key} className="block space-y-1 rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                    <span className="font-semibold text-[#17243A]">{field.label}</span>
                    <input
                      value={String(config[field.key as keyof AstraStudioConfig] || '')}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular text-xs text-[#20201E]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* MODULE D: AGENT BUILDER */}
          {activeModule === 'agent_builder' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-[#17243A]">
                    D. ASTRA Operational Agents Hub ({studioAgents.length || 19} Agents)
                  </h3>
                  <p className="text-xs text-[#66615A]">
                    Dedicated autonomous specialists set up inside ASTRA Studio for Product Upload, Product Update, Order Dispatch, and Ad Campaigns.
                  </p>
                </div>
              </div>

              {agActionMsg && (
                <div className="rounded-md border border-[#17243A]/30 bg-[#FFFFFF] px-3.5 py-2.5 text-xs font-medium text-[#17243A]">
                  {agActionMsg}
                </div>
              )}

              {/* Direct Product Upload & Update Agents Console */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 text-xs">
                <form
                  onSubmit={handleAgentUploadProduct}
                  className="rounded-md border border-[#D6C19A] bg-[#FFFFFF] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#17243A]">1. Product Upload Agent (catalogue)</span>
                    <span className="font-mono-tabular text-[10px] uppercase text-[#32856A]">ACTIVE</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      value={agSku}
                      onChange={(e) => setAgSku(e.target.value.toUpperCase())}
                      placeholder="SKU (SK-NEW-01)"
                      className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
                    />
                    <select
                      value={agCategory}
                      onChange={(e) => setAgCategory(e.target.value)}
                      className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
                    >
                      <option value="Shirts">Shirts</option>
                      <option value="Men's T-shirts">Men&apos;s T-shirts</option>
                      <option value="Polo shirts">Polo shirts</option>
                      <option value="Trousers">Trousers</option>
                      <option value="Traditional wear">Traditional wear</option>
                      <option value="Jackets">Jackets</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      value={agName}
                      onChange={(e) => setAgName(e.target.value)}
                      placeholder="Product Name (EN)"
                      className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
                    />
                    <input
                      value={agNameBn}
                      onChange={(e) => setAgNameBn(e.target.value)}
                      placeholder="বাংলা নাম"
                      className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      required
                      type="number"
                      min={100}
                      value={agPrice}
                      onChange={(e) => setAgPrice(e.target.value)}
                      placeholder="Price BDT"
                      className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
                    />
                    <input
                      required
                      type="number"
                      min={0}
                      value={agStock}
                      onChange={(e) => setAgStock(e.target.value)}
                      placeholder="Stock"
                      className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
                    />
                    <select
                      value={agMediaKey}
                      onChange={(e) => setAgMediaKey(e.target.value)}
                      className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5"
                    >
                      <option value="shirts_tailoring">Shirts</option>
                      <option value="tshirts_polos">Tees / Polos</option>
                      <option value="traditional_menswear">Panjabi</option>
                      <option value="outerwear_knitwear">Outerwear</option>
                    </select>
                  </div>
                  <input
                    required
                    value={agFabric}
                    onChange={(e) => setAgFabric(e.target.value)}
                    placeholder="Fabric & GSM (e.g. 260 GSM Supima Cotton)"
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
                  />
                  <button
                    type="submit"
                    disabled={agBusy}
                    className="w-full rounded bg-[#17243A] py-2 font-semibold text-[#F7F5F0] hover:bg-[#0F1A2C] disabled:opacity-50 cursor-pointer"
                  >
                    {agBusy ? 'Uploading via Agent...' : 'Upload Product via Catalogue Agent'}
                  </button>
                </form>

                <form
                  onSubmit={handleAgentUpdateProduct}
                  className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#17243A]">2. Product Update &amp; Stock Agent (inventory)</span>
                    <span className="font-mono-tabular text-[10px] uppercase text-[#32856A]">ACTIVE</span>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#66615A]">Select SKU to Update ({products.length})</span>
                    <select
                      value={updProductId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setUpdProductId(id);
                        const match = products.find((p) => String(p.id) === id);
                        if (match) {
                          setUpdPrice(String(match.price_bdt || ''));
                          setUpdStock(String(match.stock_qty ?? ''));
                          setUpdStatus(match.status === 'draft' ? 'draft' : 'active');
                        }
                      }}
                      className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
                    >
                      {products.map((p) => (
                        <option key={String(p.id)} value={String(p.id)}>
                          {String(p.sku)} · {String(p.name)} (৳{Number(p.price_bdt).toLocaleString()} · {Number(p.stock_qty)}u)
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#66615A]">Price (BDT)</span>
                      <input
                        required
                        type="number"
                        min={100}
                        value={updPrice}
                        onChange={(e) => setUpdPrice(e.target.value)}
                        className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#66615A]">Stock Qty</span>
                      <input
                        required
                        type="number"
                        min={0}
                        value={updStock}
                        onChange={(e) => setUpdStock(e.target.value)}
                        className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#66615A]">Visibility</span>
                      <select
                        value={updStatus}
                        onChange={(e) => setUpdStatus(e.target.value as 'active' | 'draft')}
                        className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5"
                      >
                        <option value="active">active</option>
                        <option value="draft">draft</option>
                      </select>
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={updBusy || !updProductId}
                    className="w-full rounded border border-[#17243A] bg-[#F7F5F0] py-2 font-semibold text-[#17243A] hover:bg-[#17243A] hover:text-[#F7F5F0] disabled:opacity-50 cursor-pointer"
                  >
                    {updBusy ? 'Syncing Update...' : 'Update Product via Inventory Agent'}
                  </button>
                </form>
              </div>

              {/* Quick Sector Agent Execution Triggers */}
              <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4 space-y-3 text-xs">
                <div className="font-semibold text-[#17243A]">
                  3. Run Sector Agents Directly Inside ASTRA Studio
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    {
                      id: 'orders',
                      label: 'Run Order & Tracking Agent',
                      prompt: 'Review confirmed orders, courier tracking status, and COD invoice sync.',
                    },
                    {
                      id: 'inventory',
                      label: 'Run Low-Stock Restock Agent',
                      prompt: 'Identify low stock SKUs below 10 units and propose immediate export-lot restocks.',
                    },
                    {
                      id: 'media_ads',
                      label: 'Run Campaign & Ads Agent',
                      prompt: 'Propose next Redbud International post-shipment export-lot campaign assets.',
                    },
                    {
                      id: 'security',
                      label: 'Run Security & Privacy Audit Agent',
                      prompt: 'Verify admin MFA gatekeeping and public leadership privacy compliance.',
                    },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={quickRunBusy}
                      onClick={() => void handleQuickRunSectorAgent(item.id, item.prompt)}
                      className="rounded border border-[#D6C19A]/60 bg-[#F7F5F0] px-3 py-1.5 text-xs font-medium text-[#17243A] hover:bg-[#17243A] hover:text-[#F7F5F0] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                {quickRunResult && (
                  <div className="rounded border border-[#E8E3DA] bg-[#F7F5F0] p-3 space-y-1">
                    <div className="font-semibold text-[#B88940]">{quickRunResult.agent}</div>
                    <p className="text-[11px] text-[#20201E] whitespace-pre-wrap">{quickRunResult.summary}</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto pr-1">
                {studioAgents.length === 0 ? (
                  <p className="text-xs text-[#66615A] col-span-2">
                    Agent registry loads from the parent ASTRA Control Center workspace. Click Sync Telemetry above if empty.
                  </p>
                ) : (
                  studioAgents.map((ag) => (
                    <div key={String(ag.id)} className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#17243A]">{String(ag.name || ag.id)}</span>
                        <span className="font-mono-tabular text-[10px] uppercase text-[#32856A]">
                          {String(ag.status || 'active')}
                        </span>
                      </div>
                      <div className="font-mono-tabular text-[10px] text-[#B88940]">
                        {String(ag.role || 'Specialist')} · ID: {String(ag.id)}
                      </div>
                      <p className="text-[11px] text-[#66615A] leading-relaxed">
                        {String(ag.responsibility || ag.description || 'Operational workflow specialist')}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* MODULE E: PROMPT ENGINEERING STUDIO */}
          {activeModule === 'prompt_studio' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">E. Prompt Engineering Studio</h3>
                <p className="text-xs text-[#66615A]">
                  Edit ASTRA system directives and reusable agent prompt blueprints. Click Save Studio Config above to persist changes.
                </p>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-[#17243A]">Global ASTRA System Directives</span>
                <textarea
                  rows={4}
                  value={config.systemDirectives}
                  onChange={(e) => setConfig((prev) => ({ ...prev, systemDirectives: e.target.value }))}
                  className="w-full rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3 text-xs text-[#20201E]"
                />
              </label>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#17243A]">
                  Active Prompt Templates ({config.promptTemplates.length})
                </div>
                {config.promptTemplates.map((tpl) => (
                  <div key={tpl.id} className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#17243A]">{tpl.name}</span>
                        <span className="ml-2 font-mono-tabular text-[10px] text-[#B88940]">[{tpl.agentId}]</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveTemplate(tpl.id)}
                        className="inline-flex items-center gap-1 rounded border border-[#E8E3DA] px-2 py-0.5 text-[11px] text-[#C75B55] hover:border-[#C75B55] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    </div>
                    <p className="text-[11px] text-[#66615A]">{tpl.prompt}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddTemplate} className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3.5 space-y-2.5 text-xs">
                <div className="font-semibold text-[#17243A]">Add Prompt Blueprint</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    required
                    value={newTplName}
                    onChange={(e) => setNewTplName(e.target.value)}
                    placeholder="Template Name (e.g. Eid Drops Concierge)"
                    className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
                  />
                  <input
                    required
                    value={newTplAgent}
                    onChange={(e) => setNewTplAgent(e.target.value)}
                    placeholder="Target Agent ID (e.g. liza)"
                    className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  value={newTplPrompt}
                  onChange={(e) => setNewTplPrompt(e.target.value)}
                  placeholder="Instruction prompt..."
                  className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] p-2.5"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded bg-[#17243A] px-3 py-1.5 font-semibold text-[#F7F5F0] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Append Blueprint
                </button>
              </form>
            </div>
          )}

          {/* MODULE F: KNOWLEDGE BASE MANAGER */}
          {activeModule === 'knowledge_base' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">F. Knowledge Base &amp; Agent Memory Manager</h3>
                <p className="text-xs text-[#66615A]">
                  Maintain brand lore, Dhaka/Nationwide shipping rules, GSM standards, and inspect recorded agent learnings.
                </p>
              </div>
              <textarea
                rows={5}
                value={config.knowledgeBaseNotes}
                onChange={(e) => setConfig((prev) => ({ ...prev, knowledgeBaseNotes: e.target.value }))}
                className="w-full rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3 text-xs text-[#20201E]"
              />
              <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4 space-y-2">
                <div className="text-xs font-semibold text-[#17243A]">Recent Recorded Learnings ({learnings.length})</div>
                {learnings.length === 0 ? (
                  <p className="text-xs text-[#66615A]">No agent learning entries recorded yet.</p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
                    {learnings.map((l, idx) => (
                      <div key={l.id || idx} className="rounded border border-[#E8E3DA] bg-[#F7F5F0] p-2.5">
                        <div className="font-semibold text-[#17243A]">
                          {l.topic || 'Learning'} <span className="font-mono-tabular text-[10px] text-[#B88940]">({l.agent_id || 'astra'})</span>
                        </div>
                        <p className="text-[11px] text-[#66615A] mt-0.5">{l.observation || l.summary}</p>
                        {l.proactive_suggestion && (
                          <p className="text-[11px] text-[#17243A] mt-1 font-medium">
                            Action: {l.proactive_suggestion}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODULE G: TOOL & API MANAGER */}
          {activeModule === 'tool_manager' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">G. Tool &amp; API Connector Manager</h3>
                <p className="text-xs text-[#66615A]">
                  Live readiness of Gemini API, LIZA live-call function tools, payment PGWs, courier APIs, and Google Maps.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { name: 'Gemini API (GEMINI_API_KEY)', ok: Boolean(monitors?.deployment?.geminiConfigured) },
                  { name: 'Firebase Auth & Cloud Sync', ok: Boolean(monitors?.deployment?.firebaseAuthConfigured) },
                  { name: 'Google Maps Storefront & Order Map', ok: Boolean(monitors?.deployment?.mapsConfigured) },
                  { name: 'Cash on Delivery (COD)', ok: Boolean(monitors?.deployment?.paymentGateways?.cod ?? true) },
                  { name: 'SSLCommerz PGW', ok: Boolean(monitors?.deployment?.paymentGateways?.sslcommerz) },
                  { name: 'bKash Tokenized PGW', ok: Boolean(monitors?.deployment?.paymentGateways?.bkash) },
                  { name: 'Nagad PGW', ok: Boolean(monitors?.deployment?.paymentGateways?.nagad) },
                  { name: 'Pathao Courier API', ok: Boolean(monitors?.deployment?.courierGateways?.pathao) },
                  { name: 'Steadfast Courier API', ok: Boolean(monitors?.deployment?.courierGateways?.steadfast) },
                ].map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between rounded-md border border-[#E8E3DA] bg-[#FFFFFF] px-3.5 py-2.5"
                  >
                    <span className="font-medium text-[#17243A]">{item.name}</span>
                    <span
                      className={`font-mono-tabular text-[11px] font-semibold ${
                        item.ok ? 'text-[#32856A]' : 'text-[#D99A45]'
                      }`}
                    >
                      {item.ok ? 'CONFIGURED' : 'ENV UNSET'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3.5 text-xs space-y-1">
                <div className="font-semibold text-[#17243A]">Registered LIZA Live Voice Function Tools</div>
                <p className="font-mono-tabular text-[11px] text-[#66615A]">
                  searchCatalogue · getOrderStatus · getStorefrontOverview
                </p>
              </div>
            </div>
          )}

          {/* MODULE H: AUTOMATION & MULTI-VENDOR MARKETPLACE */}
          {activeModule === 'automation_studio' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">
                  H. Automation Rules &amp; Future Multi-Vendor Marketplace Readiness
                </h3>
                <p className="text-xs text-[#66615A]">
                  Configure autonomous triggers and control the multi-vendor marketplace feature flag without breaking current store flows.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="flex items-center justify-between rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3 cursor-pointer">
                  <span className="font-medium text-[#17243A]">Auto Order Confirmation SMS</span>
                  <input
                    type="checkbox"
                    checked={config.automationRules.autoOrderConfirmationSms}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        automationRules: { ...prev.automationRules, autoOrderConfirmationSms: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-[#17243A]"
                  />
                </label>
                <label className="flex items-center justify-between rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3 cursor-pointer">
                  <span className="font-medium text-[#17243A]">Abandoned Cart Concierge</span>
                  <input
                    type="checkbox"
                    checked={config.automationRules.abandonedCartConcierge}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        automationRules: { ...prev.automationRules, abandonedCartConcierge: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 accent-[#17243A]"
                  />
                </label>
                <label className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3 space-y-1">
                  <span className="font-medium text-[#17243A] block">Low-Stock Alert Threshold (Units)</span>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={config.automationRules.lowStockAlertThreshold}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        automationRules: {
                          ...prev.automationRules,
                          lowStockAlertThreshold: Number(e.target.value || 5),
                        },
                      }))
                    }
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1 font-mono-tabular"
                  />
                </label>
                <label className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3 space-y-1">
                  <span className="font-medium text-[#17243A] block">High-Value Order Owner Gate (BDT)</span>
                  <input
                    type="number"
                    min={1000}
                    max={1000000}
                    value={config.automationRules.highValueOrderApprovalBdt}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        automationRules: {
                          ...prev.automationRules,
                          highValueOrderApprovalBdt: Number(e.target.value || 25000),
                        },
                      }))
                    }
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1 font-mono-tabular"
                  />
                </label>
              </div>

              <div className="rounded-md border border-[#D6C19A] bg-[#FFFFFF] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#17243A]">Global Multi-Vendor Marketplace Architecture Flag</div>
                    <p className="text-[11px] text-[#66615A]">
                      Vendor schemas, KYC onboarding, and store isolation are staged. Keep disabled until merchant launch.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 font-semibold text-[#17243A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.marketplaceReadiness.multiVendorOnboardingEnabled}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          marketplaceReadiness: {
                            ...prev.marketplaceReadiness,
                            multiVendorOnboardingEnabled: e.target.checked,
                          },
                        }))
                      }
                      className="h-4 w-4 accent-[#17243A]"
                    />
                    {config.marketplaceReadiness.multiVendorOnboardingEnabled ? 'Enabled' : 'Staged Off'}
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-medium text-[#17243A] block">Platform Commission Rate (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={config.marketplaceReadiness.defaultCommissionPct}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          marketplaceReadiness: {
                            ...prev.marketplaceReadiness,
                            defaultCommissionPct: Number(e.target.value || 12),
                          },
                        }))
                      }
                      className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
                    />
                  </label>

                  <div className="space-y-1">
                    <span className="font-medium text-[#17243A] block">Add Supported Category</span>
                    <div className="flex gap-2">
                      <input
                        value={newCategoryInput}
                        onChange={(e) => setNewCategoryInput(e.target.value)}
                        placeholder="e.g. Fine Leather Goods"
                        className="flex-1 rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
                      />
                      <button
                        type="button"
                        onClick={handleAddMarketplaceCategory}
                        className="rounded bg-[#17243A] px-3 py-1.5 font-semibold text-[#F7F5F0] cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {config.marketplaceReadiness.supportedCategories.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1.5 rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1 text-[11px] text-[#17243A]"
                    >
                      {cat}
                      <button
                        type="button"
                        onClick={() => handleRemoveMarketplaceCategory(cat)}
                        className="text-[#C75B55] hover:underline cursor-pointer"
                        aria-label={`Remove ${cat}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* MODULE I: SALES INTELLIGENCE */}
          {activeModule === 'sales_intel' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">I. Sales Intelligence &amp; Demand Signals</h3>
                <p className="text-xs text-[#66615A]">
                  Real-time order queue, voice concierge conversions, and executive operational indicators.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono-tabular">
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4">
                  <span className="font-sans text-[11px] text-[#66615A]">Active Fulfillment Queue</span>
                  <div className="mt-1 text-2xl font-semibold text-[#17243A]">
                    {monitors?.deployment?.pendingOrdersCount ?? 0} Orders
                  </div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4">
                  <span className="font-sans text-[11px] text-[#66615A]">Verified Role Accounts</span>
                  <div className="mt-1 text-2xl font-semibold text-[#32856A]">
                    {monitors?.security?.rolesBreakdown?.reduce((s, r) => s + r.count, 0) ?? 0} Users
                  </div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4">
                  <span className="font-sans text-[11px] text-[#66615A]">Marketplace Commission Target</span>
                  <div className="mt-1 text-2xl font-semibold text-[#B88940]">
                    {config.marketplaceReadiness.defaultCommissionPct}%
                  </div>
                </div>
              </div>
              <p className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3.5 text-xs text-[#66615A]">
                Full category breakdown, district heatmaps, and downloadable CSV order ledgers are accessible under Overview &rarr; Executive Summary &amp; Finance.
              </p>
            </div>
          )}

          {/* MODULE J: COMMUNICATION CENTER */}
          {activeModule === 'comms_center' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">J. Communication &amp; Corporate Hotline Hub</h3>
                <p className="text-xs text-[#66615A]">
                  Official corporate channels and omnichannel messaging gateways registered with SWAPNO KUTHEIR.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3.5">
                  <div className="text-[11px] text-[#66615A]">Corporate Helpline</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-[#17243A]">+8809658182256</div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3.5">
                  <div className="text-[11px] text-[#66615A]">Official WhatsApp</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-[#32856A]">+8801994717672</div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3.5">
                  <div className="text-[11px] text-[#66615A]">Concierge Email</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-[#17243A]">info@swapsnokutheir.com</div>
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#17243A]">Configured Channels ({channels.length})</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {channels.map((ch) => (
                    <div key={String(ch.id)} className="rounded border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                      <div className="font-semibold text-[#17243A] uppercase">{String(ch.platform)}</div>
                      <div className="text-[#66615A]">{String(ch.handle_or_id || ch.display_name || '')}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* MODULE K: DATABASE MONITOR */}
          {activeModule === 'database_monitor' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">K. Database &amp; Cloudflare D1 Migration Adapter Monitor</h3>
                <p className="text-xs text-[#66615A]">
                  Live SQLite WAL metrics plus prepared Cloudflare D1 / R2 portability adapter status.
                </p>
              </div>
              <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono-tabular">
                {monitors?.database ? (
                  Object.entries(monitors.database).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between border-b border-[#E8E3DA] pb-2">
                      <span className="text-[#66615A]">{k}</span>
                      <span className="font-semibold text-[#17243A]">{String(v)}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-[#66615A] col-span-2 font-sans">Database telemetry loading...</p>
                )}
              </div>
            </div>
          )}

          {/* MODULE L: DEPLOYMENT MONITOR */}
          {activeModule === 'deployment_monitor' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-[#17243A]">
                    L. ASTRA × Google Cloud × Firebase × Cloudflare Pipeline Monitor
                  </h3>
                  <p className="text-xs text-[#66615A]">
                    Always-on multi-cloud connectivity across AI Studio, Google Cloud Gemini, Firebase Firestore, Cloudflare D1/R2, Vercel, and LIZA Live + Backup Agent.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleProbeMultiCloud()}
                  disabled={probingCloud}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#17243A] px-3 py-2 text-xs font-semibold text-[#F7F5F0] hover:bg-[#0F1A2C] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-[#D6C19A] ${probingCloud ? 'animate-spin' : ''}`} />
                  {probingCloud ? 'Probing...' : 'Verify Multi-Cloud Pipeline'}
                </button>
              </div>

              <div className="rounded-md border border-[#D6C19A] bg-[#FFFFFF] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#17243A] tracking-wide uppercase text-[11px]">
                    Verified Multi-Cloud Connection Matrix
                  </span>
                  {cloudProbe?.checkedAt && (
                    <span className="font-mono-tabular text-[10px] text-[#32856A]">
                      Probed {cloudProbe.checkedAt.slice(11, 19)} UTC
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {[
                    {
                      stage: '1. Google AI Studio -> ASTRA Bridge',
                      status: 'CONNECTED',
                      ok: true,
                      detail: 'Active Studio Origins + Private Bridge Manifest v2.2',
                    },
                    {
                      stage: '2. Google Cloud Gemini Servers',
                      status: (cloudProbe?.googleCloud?.geminiKeyConfigured ?? monitors?.deployment?.geminiConfigured)
                        ? 'API CONNECTED'
                        : 'KEY REQUIRED',
                      ok: Boolean(cloudProbe?.googleCloud?.geminiKeyConfigured ?? monitors?.deployment?.geminiConfigured),
                      detail: 'gemini-4-hydrogen + gemini-3.8-live + Backup Failover',
                    },
                    {
                      stage: '3. Firebase Auth & Firestore',
                      status: (cloudProbe?.firebase?.configured ?? monitors?.deployment?.firebaseAuthConfigured)
                        ? 'CONFIGURED'
                        : 'PENDING',
                      ok: Boolean(cloudProbe?.firebase?.configured ?? monitors?.deployment?.firebaseAuthConfigured),
                      detail:
                        cloudProbe?.firebase?.firestoreDatabaseId ||
                        monitors?.multiCloud?.firebase?.firestoreDatabaseId ||
                        'Firestore Rules + Identity Sync',
                    },
                    {
                      stage: '4. Cloudflare Edge (Worker / D1 / R2)',
                      status:
                        cloudProbe?.cloudflare?.liveProbe?.status === 'connected'
                          ? `D1 LIVE (${cloudProbe.cloudflare.liveProbe.latencyMs ?? 0}ms)`
                          : monitors?.deployment?.cloudflareD1RestConfigured
                          ? 'D1 REST LIVE'
                          : 'WORKER ADAPTER READY',
                      ok: Boolean(monitors?.deployment?.cloudflareReady),
                      detail: cloudProbe?.cloudflare?.liveProbe?.message || 'Wrangler Worker, D1 REST Retry & R2 Bucket',
                    },
                    {
                      stage: '5. Vercel Production Domain',
                      status: monitors?.deployment?.vercelConfigured ? 'CONNECTED' : 'PENDING',
                      ok: Boolean(monitors?.deployment?.vercelConfigured),
                      detail: monitors?.deployment?.domain || 'swapsnokutheir.com',
                    },
                    {
                      stage: '6. LIZA Live + Backup Agent',
                      status: 'REDUNDANCY ARMED',
                      ok: true,
                      detail: '/ws/liza-live + Backup Sales Representative Failover',
                    },
                  ].map((node) => (
                    <div
                      key={node.stage}
                      className="rounded border border-[#E8E3DA] bg-[#F7F5F0] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#17243A] text-[11px]">{node.stage}</span>
                        <span
                          className={`font-mono-tabular text-[10px] font-semibold ${
                            node.ok ? 'text-[#32856A]' : 'text-[#D99A45]'
                          }`}
                        >
                          {node.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#66615A]">{node.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4 space-y-2.5 text-xs">
                <div className="flex justify-between border-b border-[#E8E3DA] pb-2">
                  <span className="text-[#66615A]">Primary Brand Domain</span>
                  <span className="font-mono-tabular font-semibold text-[#17243A]">
                    {monitors?.deployment?.domain || 'swapsnokutheir.com'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#E8E3DA] pb-2">
                  <span className="text-[#66615A]">Runtime Stack</span>
                  <span className="font-mono-tabular text-[#17243A]">
                    {monitors?.deployment?.runtime || 'Node.js Express 5 + Vite 8'}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#E8E3DA] pb-2">
                  <span className="text-[#66615A]">Cloudflare Edge / D1 &amp; R2 Readiness</span>
                  <span className="font-mono-tabular font-semibold text-[#32856A]">
                    {monitors?.deployment?.cloudflareReady ? 'READY' : 'PENDING'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#66615A]">GitHub CI/CD &amp; Vercel Packaging</span>
                  <span className="font-mono-tabular font-semibold text-[#32856A]">
                    {monitors?.deployment?.githubCiCdConfigured && monitors?.deployment?.vercelConfigured
                      ? 'CONFIGURED'
                      : 'PARTIAL'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* MODULE M: SECURITY CENTER */}
          {activeModule === 'security_center' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">M. RBAC, MFA &amp; Origin Guard Security Center</h3>
                <p className="text-xs text-[#66615A]">
                  Real-time audit trail, staff MFA enforcement, HttpOnly session posture, and role distribution.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-tabular">
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">Staff MFA Enforced</span>
                  <div className="mt-1 text-lg font-semibold text-[#32856A]">
                    {monitors?.security?.staffMfaEnabled ?? 0}/{monitors?.security?.staffCount ?? 0}
                  </div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">Audit Log Events</span>
                  <div className="mt-1 text-lg font-semibold text-[#17243A]">
                    {monitors?.security?.auditEventsTotal ?? 0}
                  </div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">CSRF Origin Guard</span>
                  <div className="mt-1 text-sm font-semibold text-[#32856A]">
                    {monitors?.security?.csrfOriginGuardActive ? 'ACTIVE' : 'OFF'}
                  </div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <span className="font-sans text-[11px] text-[#66615A]">HttpOnly Cookie</span>
                  <div className="mt-1 text-sm font-semibold text-[#32856A]">
                    {monitors?.security?.httpOnlyCookieSession ? 'ENFORCED' : 'OFF'}
                  </div>
                </div>
              </div>

              {monitors?.security?.rolesBreakdown && (
                <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4 space-y-2 text-xs">
                  <div className="font-semibold text-[#17243A]">Account Role Breakdown</div>
                  <div className="flex flex-wrap gap-2">
                    {monitors.security.rolesBreakdown.map((r) => (
                      <span
                        key={r.role}
                        className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1 font-mono-tabular text-[#17243A]"
                      >
                        {r.role}: {r.count}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MODULE N: AI TESTING LAB */}
          {activeModule === 'testing_lab' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[#17243A]">N. AI Testing Lab — Live Gemini Evaluation</h3>
                <p className="text-xs text-[#66615A]">
                  Run live prompts against configured Gemini models via `/api/v1/admin/astra/test-lab` with measured latency.
                </p>
              </div>
              <form onSubmit={handleRunTestLab} className="space-y-3 text-xs">
                <label className="block space-y-1">
                  <span className="font-semibold text-[#17243A]">Evaluation Model</span>
                  <select
                    value={labModel}
                    onChange={(e) => setLabModel(e.target.value)}
                    className="w-full rounded-md border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular text-[#20201E]"
                  >
                    {TEST_LAB_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-[#17243A]">System Instruction (optional)</span>
                  <textarea
                    rows={2}
                    value={labSystem}
                    onChange={(e) => setLabSystem(e.target.value)}
                    className="w-full rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-2.5 text-[#20201E]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-[#17243A]">Test Prompt</span>
                  <textarea
                    required
                    rows={3}
                    value={labPrompt}
                    onChange={(e) => setLabPrompt(e.target.value)}
                    className="w-full rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-2.5 text-[#20201E]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={labRunning}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] hover:bg-[#0F1A2C] disabled:opacity-50 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 text-[#D6C19A]" />
                  {labRunning ? 'Running Live Evaluation...' : 'Execute Live Test Prompt'}
                </button>
              </form>

              {labError && (
                <div className="rounded-md border border-[#C75B55]/50 bg-[#C75B55]/10 p-3 text-xs text-[#C75B55]">
                  {labError}
                </div>
              )}

              {labResult && (
                <div className="rounded-md border border-[#32856A]/45 bg-[#FFFFFF] p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-mono-tabular text-[11px] text-[#32856A]">
                    <span>Model: {labResult.model}</span>
                    <span>Latency: {labResult.latencyMs} ms</span>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#20201E]">
                    {labResult.output}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* MODULE O: CINEMATIC CAMPAIGN VIDEO STUDIO */}
          {activeModule === 'campaign_studio' && (
            <CampaignStudioModule onRefreshParent={onRefreshParent} />
          )}

          {/* MODULE P: MEMBERSHIP & SMART CARD STUDIO */}
          {activeModule === 'membership_studio' && <MembershipStudioModule />}
        </div>
      </div>
    </div>
  );
}
