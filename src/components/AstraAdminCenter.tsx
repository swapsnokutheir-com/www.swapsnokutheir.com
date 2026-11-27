import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Boxes,
  Megaphone,
  Plug,
  Play,
  Check,
  X,
  Lock,
  Phone,
  MessageCircle,
  Sparkles,
  Plus,
  RefreshCw,
  Activity,
  Camera,
  Copy,
  Search,
  Globe,
  BookOpen,
  ExternalLink,
} from 'lucide-react';
import type {
  CustomerInquiry,
  LeadershipProfile,
  LisaAdminSettings,
  Product,
  UserProfile,
  UserRole,
} from '../types/commerce';
import { GoogleSheetsPickerPanel } from './GoogleSheetsPickerPanel';
import { AstraIntelligenceStudio } from './AstraIntelligenceStudio';
import { navigateTo } from '../lib/router';
import {
  ASTRA_PIPELINE_ORIGIN,
  ASTRA_PIPELINE_PROJECT,
  ASTRA_PIPELINE_WIDGET_URL,
  getAstraWidgetTelemetry,
  reloadAstraPipelineScript,
  type AstraWidgetTelemetry,
} from '../lib/astraPipeline';

interface PlatformEngagementMetric {
  platform: 'facebook' | 'instagram' | 'whatsapp';
  label: string;
  channelId: string;
  displayName: string;
  handleOrId: string;
  webhookPath: string;
  autoReplyEnabled: boolean;
  channelConfigStatus: string;
  connectionStatus: 'live_connected' | 'graph_error' | 'awaiting_credentials';
  graphConnected: boolean;
  externalMetrics: Record<string, string | number | null> | null;
  externalError: string | null;
  internalMetrics: {
    publishedCount: number;
    queuedPostsCount: number;
    draftsCount: number;
    inboundCount: number;
    outboundLiveCount: number;
    outboundQueuedCount: number;
    failedCount: number;
    last24hMessages: number;
  };
  lastActivityAt: string | null;
}

interface EngagementTelemetryPayload {
  checkedAt: string;
  summary: {
    liveConnectedPlatforms: number;
    totalPlatforms: number;
    totalInbound: number;
    totalOutboundLive: number;
    totalOutboundQueued: number;
    totalPublishedPosts: number;
  };
  platforms: PlatformEngagementMetric[];
}

export type ControlCenterTab = 'overview' | 'astra_studio' | 'inventory' | 'campaigns' | 'integrations';
type OverviewSubTab = 'executive' | 'orders' | 'finance' | 'customers' | 'lisa' | 'agents';
type InventorySubTab = 'stock' | 'catalogue' | 'vendors';
type CampaignsSubTab = 'social' | 'studio' | 'cms' | 'promos';
type IntegrationsSubTab = 'pipeline' | 'sheets' | 'security';

const PRIMARY_TABS: Array<{
  id: ControlCenterTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'astra_studio', label: 'ASTRA Studio', icon: Sparkles },
  { id: 'inventory', label: 'Inventory Management', icon: Boxes },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { id: 'integrations', label: 'Integration Settings', icon: Plug },
];

interface AstraAdminCenterProps {
  user: UserProfile | null;
  storefrontProducts?: Product[];
  onOpenAccountModal: () => void;
  onCatalogueChanged: () => void;
}

export function AstraAdminCenter({
  user,
  storefrontProducts = [],
  onOpenAccountModal,
  onCatalogueChanged,
}: AstraAdminCenterProps) {
  const [activeTab, setActiveTab] = useState<ControlCenterTab>('overview');
  const [overviewSubTab, setOverviewSubTab] = useState<OverviewSubTab>('executive');
  const [inventorySubTab, setInventorySubTab] = useState<InventorySubTab>('stock');
  const [campaignsSubTab, setCampaignsSubTab] = useState<CampaignsSubTab>('social');
  const [integrationsSubTab, setIntegrationsSubTab] = useState<IntegrationsSubTab>('pipeline');

  const [workspace, setWorkspace] = useState<Record<string, unknown> | null>(null);
  const [bridgeManifest, setBridgeManifest] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [guidelinesOpen, setGuidelinesOpen] = useState(false);

  // Astra Command Input
  const [command, setCommand] = useState('');
  const [planning, setPlanning] = useState(false);
  const [astraFeedback, setAstraFeedback] = useState('');

  // Inventory search & filter state
  const [inventoryQuery, setInventoryQuery] = useState('');
  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'low' | 'draft'>('all');

  // Content Studio Agent state
  const [contentChannel, setContentChannel] = useState('facebook');
  const [contentLang, setContentLang] = useState<'bilingual' | 'bn' | 'en'>('bilingual');
  const [contentProductId, setContentProductId] = useState('');
  const [contentTopic, setContentTopic] = useState('');
  const [generatingContent, setGeneratingContent] = useState(false);
  const [contentNotice, setContentNotice] = useState('');

  // Manual Content & Ad Creative Uploader state
  const [uploadChannel, setUploadChannel] = useState('storefront_ad');
  const [uploadProductId, setUploadProductId] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadCta, setUploadCta] = useState('Inspect Export Lot');
  const [uploadHashtags, setUploadHashtags] = useState('#SwapnoKutheir #ExportSurplus #OriginalRMG');
  const [uploadBrief, setUploadBrief] = useState('Post-Shipment Verified Lot');
  const [uploadMediaDataUrl, setUploadMediaDataUrl] = useState('');
  const [uploadMediaKey, setUploadMediaKey] = useState('tshirts_polos');
  const [uploadingContent, setUploadingContent] = useState(false);

  // Accounts & Finance Agent state
  const [acctType, setAcctType] = useState<
    'sale' | 'cogs' | 'delivery_cost' | 'marketing_spend' | 'operating_expense' | 'adjustment'
  >('operating_expense');
  const [acctDirection, setAcctDirection] = useState<'credit' | 'debit'>('debit');
  const [acctAmount, setAcctAmount] = useState('');
  const [acctCategory, setAcctCategory] = useState('Meta Social Ads');
  const [acctNotes, setAcctNotes] = useState('');
  const [acctReport, setAcctReport] = useState<{ summary?: string; recommendations?: string[] } | null>(null);
  const [reconciling, setReconciling] = useState(false);

  // Social Channels customization & Add Channel
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editHandle, setEditHandle] = useState('');
  const [editPageUrl, setEditPageUrl] = useState('');
  const [editTone, setEditTone] = useState('');
  const [editAutoReply, setEditAutoReply] = useState('');
  const [editStatus, setEditStatus] = useState('active');
  const [newPlatform, setNewPlatform] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newHandle, setNewHandle] = useState('');
  const [newPageUrl, setNewPageUrl] = useState('');
  const [newTone, setNewTone] = useState('');
  const [channelMsg, setChannelMsg] = useState('');

  // Voice Call & WhatsApp Dispatch Agent
  const [commChannel, setCommChannel] = useState<'whatsapp' | 'voice_call'>('whatsapp');
  const [commPhone, setCommPhone] = useState('');
  const [commName, setCommName] = useState('');
  const [commScript, setCommScript] = useState('');
  const [commNotice, setCommNotice] = useState('');

  // Direct Sub-Agent Delegation
  const [delegateAgentId, setDelegateAgentId] = useState('coding');
  const [delegatePrompt, setDelegatePrompt] = useState('');
  const [delegateOutput, setDelegateOutput] = useState<{
    result: string;
    stepsTaken: string[];
    proactiveSuggestions?: string[];
    agentName: string;
  } | null>(null);
  const [delegating, setDelegating] = useState(false);

  // Meta, Instagram & WhatsApp Real-Time Engagement Telemetry
  const [engagement, setEngagement] = useState<EngagementTelemetryPayload | null>(null);
  const [loadingEngagement, setLoadingEngagement] = useState(false);
  const [liveSyncEnabled, setLiveSyncEnabled] = useState(true);

  // Analytics Report State
  const [analytics, setAnalytics] = useState<{
    summary: {
      totalOrders: number;
      totalRevenueBdt: number;
      totalDiscountsBdt: number;
      avgOrderValueBdt: number;
      activeProducts: number;
      totalInventoryUnits: number;
      lowStockCount: number;
    };
    revenueByCategory: Array<{ category: string; units: number; revenueBdt: number }>;
    ordersByDistrict: Array<{ district: string; count: number; totalBdt: number }>;
    paymentMix: Array<{ method: string; count: number; totalBdt: number }>;
    topProducts: Array<{ sku: string; name: string; unitsSold: number; revenueBdt: number }>;
  } | null>(null);

  // Catalogue Add / Inline Edit State
  const [showNewProductForm, setShowNewProductForm] = useState(false);
  const [npSku, setNpSku] = useState('');
  const [npName, setNpName] = useState('');
  const [npNameBn, setNpNameBn] = useState('');
  const [npCategory, setNpCategory] = useState('Shirts');
  const [npFabric, setNpFabric] = useState('100% Combed Egyptian Cotton');
  const [npDesc, setNpDesc] = useState('');
  const [npPrice, setNpPrice] = useState('3200');
  const [npCompareAt, setNpCompareAt] = useState('');
  const [npStock, setNpStock] = useState('25');
  const [npMediaKey, setNpMediaKey] = useState('shirts_tailoring');
  const [catalogueNotice, setCatalogueNotice] = useState('');
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [editProdPrice, setEditProdPrice] = useState('');
  const [editProdStock, setEditProdStock] = useState('');

  // Order Courier / Tracking Inline Drafts
  const [courierDrafts, setCourierDrafts] = useState<Record<string, { partner: string; code: string }>>({});
  const [orderNotice, setOrderNotice] = useState('');

  // Promo Coupons Management State
  const [cpCode, setCpCode] = useState('');
  const [cpDesc, setCpDesc] = useState('');
  const [cpType, setCpType] = useState<'percentage' | 'fixed_bdt'>('percentage');
  const [cpValue, setCpValue] = useState('15');
  const [cpMinOrder, setCpMinOrder] = useState('2500');
  const [couponNotice, setCouponNotice] = useState('');

  // Telegram Dispatch State
  const [tgChatId, setTgChatId] = useState('');
  const [tgMessage, setTgMessage] = useState('');
  const [tgNotice, setTgNotice] = useState('');

  // SMS Campaign & Promo Offer Dispatcher State
  const [smsTitle, setSmsTitle] = useState('');
  const [smsAudience, setSmsAudience] = useState<'all_phones' | 'verified_phones' | 'repeat_buyers'>('all_phones');
  const [smsMessage, setSmsMessage] = useState('');
  const [smsTestPhone, setSmsTestPhone] = useState('');
  const [smsBusy, setSmsBusy] = useState(false);
  const [smsNotice, setSmsNotice] = useState('');

  // Loyalty Credit Grant & Gift Voucher Minting State
  const [grantIdentifier, setGrantIdentifier] = useState('');
  const [grantAmount, setGrantAmount] = useState('500');
  const [grantNotes, setGrantNotes] = useState('VIP Atelier Appreciation Credit');
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantNotice, setGrantNotice] = useState('');
  const [gvCode, setGvCode] = useState('');
  const [gvAmount, setGvAmount] = useState('500');
  const [gvMinOrder, setGvMinOrder] = useState('1500');
  const [gvBusy, setGvBusy] = useState(false);
  const [gvNotice, setGvNotice] = useState('');

  // Storefront CMS State (Announcement Bar, Hero Slides, SEO Settings)
  const [cmsNotice, setCmsNotice] = useState('');
  const [annEn, setAnnEn] = useState('');
  const [annBn, setAnnBn] = useState('');
  const [annLink, setAnnLink] = useState('/shop');
  const [annBgColor, setAnnBgColor] = useState('#303030');
  const [annTextColor, setAnnTextColor] = useState('#F5F0E7');
  const [annAccentColor, setAnnAccentColor] = useState('#D8C6A5');
  const [annActive, setAnnActive] = useState(true);

  const [heroTitleEn, setHeroTitleEn] = useState('');
  const [heroTitleBn, setHeroTitleBn] = useState('');
  const [heroSubEn, setHeroSubEn] = useState('');
  const [heroSubBn, setHeroSubBn] = useState('');
  const [heroBadge, setHeroBadge] = useState('UP TO 20% OFF');
  const [heroCtaEn, setHeroCtaEn] = useState('Shop Collection');
  const [heroCtaBn, setHeroCtaBn] = useState('কালেকশন দেখুন');
  const [heroCtaUrl, setHeroCtaUrl] = useState('/shop');
  const [heroMediaKey, setHeroMediaKey] = useState('hero_editorial');
  const [heroSlideType, setHeroSlideType] = useState<'image' | 'video'>('image');
  const [heroMediaDataUrl, setHeroMediaDataUrl] = useState('');

  const [seoBrandName, setSeoBrandName] = useState('SWAPNO KUTHEIR | স্বপ্ন কুঠির');
  const [seoTitleEn, setSeoTitleEn] = useState('');
  const [seoDescEn, setSeoDescEn] = useState('');
  const [seoEmail, setSeoEmail] = useState('info@swapsnokutheir.com');
  const [seoPhone, setSeoPhone] = useState('+8809658182256');
  const [seoWhatsapp, setSeoWhatsapp] = useState('+8801994717672');
  const [seoOfficeAddress, setSeoOfficeAddress] = useState('Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh.');
  const [seoWebsite, setSeoWebsite] = useState('https://swapsnokutheir.com');
  const [seoLat, setSeoLat] = useState('23.6070');
  const [seoLng, setSeoLng] = useState('89.8429');

  // Leadership Cards Editor State
  const [leadershipDrafts, setLeadershipDrafts] = useState<Record<string, LeadershipProfile>>({});
  const [leadershipNotice, setLeadershipNotice] = useState('');

  // LISA AI Control Center & Inquiries State
  const [lisaEnabled, setLisaEnabled] = useState(true);
  const [lisaDisplayName, setLisaDisplayName] = useState('LIZA (LISA AI)');
  const [lisaPersonality, setLisaPersonality] = useState('');
  const [lisaSalesInstructions, setLisaSalesInstructions] = useState('');
  const [lisaBusinessHours, setLisaBusinessHours] = useState('09:00 AM – 11:00 PM BST (Saturday–Thursday & Online 24/7)');
  const [lisaEscalationRules, setLisaEscalationRules] = useState('');
  const [lisaLanguages, setLisaLanguages] = useState<string[]>(['bn', 'en', 'bilingual']);
  const [lisaKnowledge, setLisaKnowledge] = useState({
    products: true,
    bundles: true,
    policies: true,
    faqs: true,
    companyLeadership: true,
  });
  const [lisaAbandonedCart, setLisaAbandonedCart] = useState(true);
  const [lisaNotice, setLisaNotice] = useState('');
  const [savingLisa, setSavingLisa] = useState(false);

  const [inquiriesFilter, setInquiriesFilter] = useState<'all' | 'open' | 'handover_requested' | 'in_progress' | 'resolved'>('all');
  const [inquiryNotesDraft, setInquiryNotesDraft] = useState<Record<string, string>>({});
  const [inquiryNotice, setInquiryNotice] = useState('');
  const [roleNotice, setRoleNotice] = useState('');

  const isPrivileged = Boolean(
    user &&
      ['owner', 'managing_director', 'admin', 'manager', 'sales_manager', 'content_manager', 'support'].includes(
        user.role
      ) &&
      user.mfa_verified === 1
  );

  const loadEngagement = async () => {
    if (!isPrivileged) return;
    setLoadingEngagement(true);
    try {
      const res = await fetch('/api/v1/admin/channels/engagement');
      if (res.ok) {
        const data = (await res.json()) as EngagementTelemetryPayload;
        setEngagement(data);
      }
    } catch {
      // Non-fatal
    } finally {
      setLoadingEngagement(false);
    }
  };

  const loadWorkspace = async () => {
    if (!isPrivileged) return;
    setLoading(true);
    setErr('');
    try {
      const [wsRes, manifestRes, engRes, analyticsRes] = await Promise.all([
        fetch('/api/v1/admin/workspace'),
        fetch('/api/v1/astra-bridge/manifest'),
        fetch('/api/v1/admin/channels/engagement'),
        fetch('/api/v1/admin/analytics'),
      ]);
      const wsData = await wsRes.json();
      if (!wsRes.ok) {
        setErr(wsData.error || 'Access denied.');
        return;
      }
      setWorkspace(wsData);
      if (wsData.announcement) {
        setAnnEn(String(wsData.announcement.text_en || ''));
        setAnnBn(String(wsData.announcement.text_bn || ''));
        setAnnLink(String(wsData.announcement.link_url || '/shop'));
        setAnnBgColor(String(wsData.announcement.bg_color || '#303030'));
        setAnnTextColor(String(wsData.announcement.text_color || '#F5F0E7'));
        setAnnAccentColor(String(wsData.announcement.accent_color || '#D8C6A5'));
        setAnnActive(Number(wsData.announcement.active) === 1);
      }
      if (wsData.seoSettings) {
        setSeoBrandName(String(wsData.seoSettings.brand_name_en || wsData.seoSettings.brand_name || 'SWAPNO KUTHEIR | স্বপ্ন কুঠির'));
        setSeoTitleEn(String(wsData.seoSettings.seo_title || wsData.seoSettings.meta_title_en || ''));
        setSeoDescEn(String(wsData.seoSettings.seo_description || wsData.seoSettings.meta_description_en || ''));
        setSeoEmail(String(wsData.seoSettings.support_email || 'info@swapsnokutheir.com'));
        setSeoPhone(String(wsData.seoSettings.support_phone || '+8809658182256'));
        setSeoWhatsapp(String(wsData.seoSettings.whatsapp_number || '+8801994717672'));
        setSeoOfficeAddress(
          String(
            wsData.seoSettings.office_address ||
              wsData.seoSettings.flagship_address ||
              'Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh.'
          )
        );
        setSeoWebsite(String(wsData.seoSettings.official_website || 'https://swapsnokutheir.com'));
        setSeoLat(String(wsData.seoSettings.office_lat || '23.6070'));
        setSeoLng(String(wsData.seoSettings.office_lng || '89.8429'));
      }
      if (Array.isArray(wsData.leadershipProfiles)) {
        const nextDrafts: Record<string, LeadershipProfile> = {};
        for (const p of wsData.leadershipProfiles as LeadershipProfile[]) {
          nextDrafts[p.slug] = p;
        }
        setLeadershipDrafts(nextDrafts);
      }
      if (wsData.lisaSettings) {
        const ls = wsData.lisaSettings as LisaAdminSettings;
        setLisaEnabled(Number(ls.enabled) === 1);
        setLisaDisplayName(String(ls.display_name || 'LIZA (LISA AI)'));
        setLisaPersonality(String(ls.personality || ''));
        setLisaSalesInstructions(String(ls.sales_instructions || ''));
        setLisaBusinessHours(String(ls.business_hours || ''));
        setLisaEscalationRules(String(ls.escalation_rules || ''));
        setLisaAbandonedCart(Number(ls.abandoned_cart_recovery_enabled) === 1);
        try {
          const parsedLangs = JSON.parse(String(ls.languages_json || '["bn","en","bilingual"]'));
          if (Array.isArray(parsedLangs)) setLisaLanguages(parsedLangs.map(String));
        } catch {
          // keep default
        }
        try {
          const parsedKs = JSON.parse(String(ls.knowledge_sources_json || '{}'));
          setLisaKnowledge({
            products: parsedKs.products !== false,
            bundles: parsedKs.bundles !== false,
            policies: parsedKs.policies !== false,
            faqs: parsedKs.faqs !== false,
            companyLeadership: parsedKs.companyLeadership !== false,
          });
        } catch {
          // keep default
        }
      }
      if (manifestRes.ok) {
        setBridgeManifest(await manifestRes.json());
      }
      if (engRes.ok) {
        setEngagement((await engRes.json()) as EngagementTelemetryPayload);
      }
      if (analyticsRes.ok) {
        setAnalytics(await analyticsRes.json());
      }
    } catch {
      setErr('Unable to load Astra workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadWorkspace();
  }, [isPrivileged]);

  useEffect(() => {
    if (!isPrivileged || !liveSyncEnabled) return;
    const viewingTelemetry =
      (activeTab === 'overview' && overviewSubTab === 'executive') ||
      (activeTab === 'campaigns' && campaignsSubTab === 'social');
    if (!viewingTelemetry) return;
    const timer = window.setInterval(() => {
      void loadEngagement();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [isPrivileged, liveSyncEnabled, activeTab, overviewSubTab, campaignsSubTab]);

  const sendAstraCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim() || planning) return;
    setPlanning(true);
    setAstraFeedback('');
    try {
      const res = await fetch('/api/v1/astra/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instruction: command.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAstraFeedback(data.error || 'Astra could not process instruction.');
        return;
      }
      setCommand('');
      setAstraFeedback(
        data.status === 'executed'
          ? `Astra routed to ${data.plan.specialistAgent} and verified backend execution.`
          : `Plan queued under AI Agents & Approvals (${data.plan.specialistAgent}) — awaiting owner authorization.`
      );
      await loadWorkspace();
      onCatalogueChanged();
    } catch {
      setAstraFeedback('Network error reaching Astra orchestrator.');
    } finally {
      setPlanning(false);
    }
  };

  const handlePlanDecision = async (planId: string, decision: 'execute' | 'reject') => {
    const res = await fetch(`/api/v1/astra/${decision}/${planId}`, { method: 'POST' });
    if (res.ok) {
      await loadWorkspace();
      onCatalogueChanged();
    }
  };

  const handleVendorDecision = async (vendorId: string, status: 'approved' | 'suspended') => {
    const res = await fetch(`/api/v1/vendors/${vendorId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, activateSelling: status === 'approved' }),
    });
    if (res.ok) await loadWorkspace();
  };

  const handlePayoutDecision = async (payoutId: string, status: 'approved' | 'paid' | 'rejected') => {
    const res = await fetch(`/api/v1/admin/affiliates/payout/${payoutId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) await loadWorkspace();
  };

  const handleOrderStatus = async (
    orderId: string,
    orderStatus: string,
    courierPartner?: string,
    trackingCode?: string
  ) => {
    setOrderNotice('');
    const res = await fetch(`/api/v1/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderStatus,
        ...(courierPartner !== undefined ? { courierPartner } : {}),
        ...(trackingCode !== undefined ? { trackingCode } : {}),
      }),
    });
    if (res.ok) {
      setOrderNotice('Order fulfillment & courier dispatch details saved.');
      await loadWorkspace();
    }
  };

  const handleStockUpdate = async (productId: string, stockQty: number, status: string) => {
    const res = await fetch(`/api/v1/admin/products/${productId}/stock`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stockQty, status }),
    });
    if (res.ok) {
      await loadWorkspace();
      onCatalogueChanged();
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatalogueNotice('');
    const res = await fetch('/api/v1/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku: npSku.trim(),
        department: 'men',
        category: npCategory,
        name: npName.trim(),
        nameBn: npNameBn.trim() || npName.trim(),
        description: npDesc.trim() || 'Export-grade tailored garment from Swapno Kutheir.',
        fabric: npFabric.trim(),
        priceBdt: Number(npPrice),
        compareAtBdt: npCompareAt ? Number(npCompareAt) : null,
        stockQty: Number(npStock),
        mediaKey: npMediaKey,
        featured: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCatalogueNotice(data.error || 'Could not create product.');
      return;
    }
    setNpSku('');
    setNpName('');
    setNpNameBn('');
    setNpDesc('');
    setShowNewProductForm(false);
    setCatalogueNotice(`Created SKU ${data.sku} and initialized price history.`);
    await loadWorkspace();
    onCatalogueChanged();
  };

  const handleSaveProductEdit = async (productId: string) => {
    setCatalogueNotice('');
    const res = await fetch(`/api/v1/admin/products/${productId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        priceBdt: Number(editProdPrice),
        stockQty: Number(editProdStock),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCatalogueNotice(data.error || 'Could not update product.');
      return;
    }
    setEditingProdId(null);
    setCatalogueNotice('Product updated — price history automatically synced.');
    await loadWorkspace();
    onCatalogueChanged();
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponNotice('');
    const res = await fetch('/api/v1/admin/coupons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: cpCode.trim().toUpperCase(),
        description: cpDesc.trim(),
        discountType: cpType,
        discountValue: Number(cpValue),
        minOrderBdt: Number(cpMinOrder || 0),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCouponNotice(data.error || 'Could not create coupon.');
      return;
    }
    setCpCode('');
    setCpDesc('');
    setCouponNotice(`Created promo code ${data.code}.`);
    await loadWorkspace();
  };

  const handleToggleCoupon = async (couponId: string, nextActive: boolean) => {
    const res = await fetch(`/api/v1/admin/coupons/${couponId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: nextActive }),
    });
    if (res.ok) await loadWorkspace();
  };

  const handleTelegramDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setTgNotice('');
    const res = await fetch('/api/v1/admin/telegram/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatId: tgChatId.trim() || undefined,
        message: tgMessage.trim(),
      }),
    });
    const data = await res.json();
    setTgNotice(data.note || (res.ok ? `Sent via Telegram Bot (msg #${data.messageId})` : data.error));
    if (res.ok || res.status === 202) {
      setTgMessage('');
      await loadWorkspace();
    }
  };

  const handleSendSmsCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsTitle.trim() || !smsMessage.trim() || smsBusy) return;
    setSmsBusy(true);
    setSmsNotice('');
    try {
      const res = await fetch('/api/v1/admin/sms-campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: smsTitle.trim(),
          audienceFilter: smsAudience,
          message: smsMessage.trim(),
          testPhone: smsTestPhone.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSmsNotice(data.error || 'SMS campaign dispatch failed.');
        return;
      }
      const c = data.campaign;
      setSmsTitle('');
      setSmsMessage('');
      setSmsTestPhone('');
      setSmsNotice(
        c.gateway_status === 'dispatched_live'
          ? `Dispatched live SMS campaign to ${c.dispatched_count}/${c.total_recipients} recipients.`
          : `Queued campaign "${c.title}" (${c.total_recipients} recipients) — status: ${c.gateway_status}.`
      );
      await loadWorkspace();
    } catch {
      setSmsNotice('Network error triggering SMS campaign.');
    } finally {
      setSmsBusy(false);
    }
  };

  const handleGrantLoyaltyCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantIdentifier.trim() || grantBusy) return;
    setGrantBusy(true);
    setGrantNotice('');
    try {
      const res = await fetch('/api/v1/admin/loyalty/grant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userIdentifier: grantIdentifier.trim(),
          amountBdt: Number(grantAmount),
          notes: grantNotes.trim() || 'VIP Atelier Appreciation Credit',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGrantNotice(data.error || 'Could not grant loyalty credit.');
        return;
      }
      setGrantIdentifier('');
      setGrantNotice(
        `Credited BDT ${Number(data.amountBdt).toLocaleString()} to ${data.customerName} (new wallet balance: BDT ${Number(data.creditBalanceBdt).toLocaleString()}).`
      );
      await loadWorkspace();
    } catch {
      setGrantNotice('Network error granting loyalty credit.');
    } finally {
      setGrantBusy(false);
    }
  };

  const handleCreateGiftVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (gvBusy) return;
    setGvBusy(true);
    setGvNotice('');
    try {
      const res = await fetch('/api/v1/admin/vouchers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: gvCode.trim() ? gvCode.trim().toUpperCase() : undefined,
          amountBdt: Number(gvAmount),
          minOrderBdt: Number(gvMinOrder || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGvNotice(data.error || 'Could not create gift voucher.');
        return;
      }
      setGvCode('');
      setGvNotice(`Minted Gift Voucher ${data.voucher.code} worth BDT ${Number(data.voucher.amount_bdt).toLocaleString()}.`);
      await loadWorkspace();
    } catch {
      setGvNotice('Network error creating gift voucher.');
    } finally {
      setGvBusy(false);
    }
  };

  const handleRunJob = async (jobId: string) => {
    const res = await fetch(`/api/v1/admin/jobs/${jobId}/run`, { method: 'POST' });
    if (res.ok) await loadWorkspace();
  };

  const handleGenerateContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contentTopic.trim() || generatingContent) return;
    setGeneratingContent(true);
    setContentNotice('');
    try {
      const res = await fetch('/api/v1/admin/content/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: contentChannel,
          lang: contentLang,
          productId: contentProductId || undefined,
          topic: contentTopic.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setContentNotice(data.error || 'Content generation failed.');
        return;
      }
      setContentTopic('');
      setContentNotice(`Content Agent created draft "${data.draft.title}" for ${contentChannel}.`);
      await loadWorkspace();
    } catch {
      setContentNotice('Network error contacting Content Agent.');
    } finally {
      setGeneratingContent(false);
    }
  };

  const handlePublishDraft = async (draftId: string, publishToStorefront = false) => {
    setContentNotice('');
    const res = await fetch(`/api/v1/admin/content/${draftId}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publishToStorefront }),
    });
    const data = await res.json();
    setContentNotice(data.message || (res.ok ? `Published! ID: ${data.externalPostId || draftId}` : data.error));
    await loadWorkspace();
    onCatalogueChanged();
  };

  const handleCreativeFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1080;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setUploadMediaDataUrl(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleUploadContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTitle.trim() || !uploadCaption.trim() || uploadingContent) return;
    setUploadingContent(true);
    setContentNotice('');
    try {
      const res = await fetch('/api/v1/admin/content/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: uploadChannel,
          lang: 'bilingual',
          productId: uploadProductId || undefined,
          title: uploadTitle.trim(),
          caption: uploadCaption.trim(),
          cta: uploadCta.trim() || undefined,
          hashtags: uploadHashtags.trim() || undefined,
          visualBrief: uploadBrief.trim() || undefined,
          mediaKey: uploadMediaDataUrl ? undefined : uploadMediaKey,
          mediaDataUrl: uploadMediaDataUrl || undefined,
          publishToStorefront: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setContentNotice(data.error || 'Could not upload creative.');
        return;
      }
      setUploadTitle('');
      setUploadCaption('');
      setUploadMediaDataUrl('');
      setContentNotice(`Uploaded & published "${data.draft.title}" to Storefront Showcase & ${uploadChannel}.`);
      await loadWorkspace();
      onCatalogueChanged();
    } catch {
      setContentNotice('Network error uploading ad creative.');
    } finally {
      setUploadingContent(false);
    }
  };

  const handleAddLedgerEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/v1/admin/accounting', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entryType: acctType,
        direction: acctDirection,
        amountBdt: Number(acctAmount),
        accountCategory: acctCategory,
        notes: acctNotes,
      }),
    });
    if (res.ok) {
      setAcctAmount('');
      setAcctNotes('');
      await loadWorkspace();
    }
  };

  const handleReconcileAccounts = async () => {
    setReconciling(true);
    try {
      const res = await fetch('/api/v1/admin/accounting/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: 'Full Swapno Kutheir (swapsnokutheir.com) financial ledger audit' }),
      });
      const data = await res.json();
      if (res.ok) {
        setAcctReport(data);
      }
    } finally {
      setReconciling(false);
    }
  };

  const handleSaveChannelEdit = async (channelId: string) => {
    const res = await fetch(`/api/v1/admin/channels/${channelId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        handleOrId: editHandle,
        pageUrl: editPageUrl,
        brandTone: editTone,
        autoReplyTemplate: editAutoReply,
        status: editStatus,
      }),
    });
    if (res.ok) {
      setEditingChannelId(null);
      setChannelMsg('Channel customization & URL saved.');
      await loadWorkspace();
      onCatalogueChanged();
    }
  };

  const handleDeleteChannel = async (channelId: string) => {
    const res = await fetch(`/api/v1/admin/channels/${channelId}`, { method: 'DELETE' });
    if (res.ok) {
      setChannelMsg('Channel removed.');
      await loadWorkspace();
      onCatalogueChanged();
    }
  };

  const handleAddCustomChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setChannelMsg('');
    const res = await fetch('/api/v1/admin/channels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: newPlatform,
        displayName: newDisplayName,
        handleOrId: newHandle,
        pageUrl: newPageUrl.trim() || undefined,
        brandTone: newTone || 'Refined Swapno Kutheir (স্বপ্ন কুঠির) bilingual luxury voice',
        autoReplyEnabled: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setChannelMsg(data.error || 'Could not add channel.');
      return;
    }
    setNewPlatform('');
    setNewDisplayName('');
    setNewHandle('');
    setNewPageUrl('');
    setNewTone('');
    setChannelMsg(`Custom channel "${data.platform}" registered.`);
    await loadWorkspace();
    onCatalogueChanged();
  };

  const handleCommDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setCommNotice('');
    const res = await fetch('/api/v1/admin/communications/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: commChannel,
        recipientPhone: commPhone,
        customerName: commName,
        lang: 'bn',
        messageOrScript: commScript,
      }),
    });
    const data = await res.json();
    setCommNotice(data.note || data.error || 'Dispatch processed.');
    if (res.ok || res.status === 202) {
      setCommScript('');
      await loadWorkspace();
    }
  };

  const handleDelegate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delegatePrompt.trim() || delegating) return;
    setDelegating(true);
    setDelegateOutput(null);
    try {
      const res = await fetch('/api/v1/astra-bridge/delegate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subAgentId: delegateAgentId,
          instruction: delegatePrompt.trim(),
          senderName: user?.email || 'Owner',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDelegateOutput({
          agentName: data.agent?.name || delegateAgentId,
          result: data.result,
          stepsTaken: data.stepsTaken || [],
          proactiveSuggestions: Array.isArray(data.proactiveSuggestions) ? data.proactiveSuggestions : [],
        });
        setDelegatePrompt('');
        await loadWorkspace();
      }
    } finally {
      setDelegating(false);
    }
  };

  const overview = (workspace?.overview || {}) as {
    totalOrders?: number;
    grossSalesBdt?: number;
    discountsBdt?: number;
  };
  const customers = (workspace?.customers || []) as Array<Record<string, unknown>>;
  const products = (workspace?.products || []) as Array<Record<string, unknown>>;
  const orders = (workspace?.orders || []) as Array<Record<string, unknown>>;
  const vendors = (workspace?.vendors || []) as Array<Record<string, unknown>>;
  const affiliates = (workspace?.affiliates || []) as Array<Record<string, unknown>>;
  const payouts = (workspace?.payouts || []) as Array<Record<string, unknown>>;
  const looks = (workspace?.looks || []) as Array<Record<string, unknown>>;
  const plans = (workspace?.plans || []) as Array<Record<string, unknown>>;
  const integrations = (workspace?.integrations || []) as Array<Record<string, unknown>>;
  const jobs = (workspace?.jobs || []) as Array<Record<string, unknown>>;
  const auditLogs = (workspace?.auditLogs || []) as Array<Record<string, unknown>>;
  const channels = (workspace?.channels || []) as Array<Record<string, unknown>>;
  const contentDrafts = (workspace?.contentDrafts || []) as Array<Record<string, unknown>>;
  const accountingEntries = (workspace?.accountingEntries || []) as Array<Record<string, unknown>>;
  const accountingSummary = (workspace?.accountingSummary || {}) as {
    totalCreditsBdt?: number;
    totalDebitsBdt?: number;
    netLedgerBdt?: number;
  };
  const communicationLogs = (workspace?.communicationLogs || []) as Array<Record<string, unknown>>;
  const coupons = (workspace?.coupons || []) as Array<Record<string, unknown>>;
  const telegramLogs = (workspace?.telegramLogs || []) as Array<Record<string, unknown>>;
  const heroSlides = (workspace?.heroSlides || []) as Array<Record<string, unknown>>;
  const smsCampaigns = (workspace?.smsCampaigns || []) as Array<Record<string, unknown>>;
  const giftVouchers = (workspace?.giftVouchers || []) as Array<Record<string, unknown>>;
  const inquiries = (workspace?.inquiries || []) as CustomerInquiry[];
  const learnings = (workspace?.learnings || []) as Array<{
    id: string;
    agent_id: string;
    topic: string;
    observation: string;
    proactive_suggestion: string;
    source_event: string;
    confidence: number;
    created_at: string;
  }>;
  const agents = (workspace?.agents || []) as Array<{
    id: string;
    name: string;
    role: string;
    sector?: string;
    parent: string | null;
  }>;

  const handleAssignUserRole = async (userId: string, role: UserRole) => {
    setRoleNotice('');
    const res = await fetch(`/api/v1/admin/users/${userId}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    const data = await res.json();
    if (!res.ok) {
      setRoleNotice(data.error || 'Unable to update user role.');
      return;
    }
    setRoleNotice(`Updated user ${userId} to role ${role.toUpperCase()}.`);
    await loadWorkspace();
  };

  const handleSaveLisaSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLisa(true);
    setLisaNotice('');
    try {
      const res = await fetch('/api/v1/admin/lisa-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: lisaEnabled,
          displayName: lisaDisplayName,
          personality: lisaPersonality,
          salesInstructions: lisaSalesInstructions,
          businessHours: lisaBusinessHours,
          escalationRules: lisaEscalationRules,
          languages: lisaLanguages.length > 0 ? lisaLanguages : ['bn', 'en'],
          knowledgeSources: lisaKnowledge,
          abandonedCartRecoveryEnabled: lisaAbandonedCart,
        }),
      });
      const data = await res.json();
      setLisaNotice(res.ok ? 'LISA AI control center settings saved & live.' : data.error || 'Could not save LISA settings.');
      if (res.ok) {
        await loadWorkspace();
        onCatalogueChanged();
      }
    } finally {
      setSavingLisa(false);
    }
  };

  const handleUpdateInquiry = async (id: string, status: CustomerInquiry['status'], adminNotes?: string) => {
    setInquiryNotice('');
    const res = await fetch(`/api/v1/admin/inquiries/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, adminNotes }),
    });
    const data = await res.json();
    if (!res.ok) {
      setInquiryNotice(data.error || 'Could not update inquiry.');
      return;
    }
    setInquiryNotice(`Inquiry ${id} marked ${status.replace('_', ' ')}.`);
    await loadWorkspace();
  };

  const handleLeadershipPhotoUpload = (slug: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 720;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        setLeadershipDrafts((prev) => ({
          ...prev,
          [slug]: { ...(prev[slug] || ({} as LeadershipProfile)), photo_data_url: dataUrl },
        }));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveLeadershipProfile = async (slug: string) => {
    const draft = leadershipDrafts[slug];
    if (!draft) return;
    setLeadershipNotice('');
    const res = await fetch(`/api/v1/admin/leadership/${slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: draft.name,
        designation: draft.designation,
        directPhone: draft.direct_phone,
        whatsappNumber: draft.whatsapp_number,
        email: draft.email,
        websiteUrl: draft.website_url,
        officeAddress: draft.office_address,
        bioEn: draft.bio_en,
        bioBn: draft.bio_bn,
        photoDataUrl: draft.photo_data_url,
      }),
    });
    const data = await res.json();
    setLeadershipNotice(
      res.ok ? `Updated digital card for ${draft.name} (/${slug}).` : data.error || 'Could not update digital card.'
    );
    if (res.ok) {
      await loadWorkspace();
      onCatalogueChanged();
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setCmsNotice('');
    const res = await fetch('/api/v1/admin/announcement', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        textEn: annEn,
        textBn: annBn,
        linkUrl: annLink,
        bgColor: annBgColor,
        textColor: annTextColor,
        accentColor: annAccentColor,
        active: annActive,
      }),
    });
    const data = await res.json();
    setCmsNotice(res.ok ? 'Announcement bar updated on storefront.' : data.error || 'Could not update announcement.');
    if (res.ok) {
      await loadWorkspace();
      onCatalogueChanged();
    }
  };

  const handleHeroImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1440;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setHeroMediaDataUrl(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleCreateHeroSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    setCmsNotice('');
    const res = await fetch('/api/v1/admin/hero-slides', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slideType: heroSlideType,
        titleEn: heroTitleEn,
        titleBn: heroTitleBn,
        subtitleEn: heroSubEn,
        subtitleBn: heroSubBn,
        discountBadge: heroBadge,
        ctaTextEn: heroCtaEn,
        ctaTextBn: heroCtaBn,
        ctaUrl: heroCtaUrl,
        mediaKey: heroMediaKey,
        mediaDataUrl: heroMediaDataUrl || undefined,
        sortOrder: heroSlides.length + 1,
        active: true,
      }),
    });
    const data = await res.json();
    setCmsNotice(res.ok ? `Added hero campaign slide "${data.slide?.title_en || heroTitleEn}".` : data.error || 'Failed to add slide.');
    if (res.ok) {
      setHeroTitleEn('');
      setHeroTitleBn('');
      setHeroSubEn('');
      setHeroSubBn('');
      setHeroMediaDataUrl('');
      await loadWorkspace();
      onCatalogueChanged();
    }
  };

  const handleToggleHeroSlide = async (slideId: string, active: boolean) => {
    setCmsNotice('');
    const res = await fetch(`/api/v1/admin/hero-slides/${slideId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    });
    if (res.ok) {
      setCmsNotice(`Hero slide ${active ? 'activated' : 'paused'}.`);
      await loadWorkspace();
      onCatalogueChanged();
    }
  };

  const handleDeleteHeroSlide = async (slideId: string) => {
    setCmsNotice('');
    const res = await fetch(`/api/v1/admin/hero-slides/${slideId}`, { method: 'DELETE' });
    if (res.ok) {
      setCmsNotice('Hero slide removed.');
      await loadWorkspace();
      onCatalogueChanged();
    }
  };

  const handleSaveSeoSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setCmsNotice('');
    const res = await fetch('/api/v1/admin/seo-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        settings: {
          brand_name_en: seoBrandName,
          seo_title: seoTitleEn,
          seo_description: seoDescEn,
          support_email: seoEmail,
          support_phone: seoPhone,
          whatsapp_number: seoWhatsapp,
          office_address: seoOfficeAddress,
          flagship_address: seoOfficeAddress,
          official_website: seoWebsite,
          office_lat: seoLat,
          office_lng: seoLng,
        },
      }),
    });
    const data = await res.json();
    setCmsNotice(res.ok ? 'Official Company Contact, Map Coordinates & SEO metadata updated.' : data.error || 'Failed to save SEO settings.');
    if (res.ok) {
      await loadWorkspace();
      onCatalogueChanged();
    }
  };

  const pendingApprovals = plans.filter((p) => p.status === 'awaiting_approval');
  const pendingVendors = vendors.filter((v) => v.status === 'pending');
  const pendingPayouts = payouts.filter((p) => p.status === 'requested');
  const lowStockProducts = products.filter((p) => Number(p.stock_qty) <= 10);
  const totalInventoryUnits = products.reduce((sum, p) => sum + Number(p.stock_qty || 0), 0);
  const totalActionableApprovals = pendingApprovals.length + pendingVendors.length + pendingPayouts.length;

  const filteredProducts = useMemo(() => {
    const q = inventoryQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (inventoryFilter === 'low' && Number(p.stock_qty) > 10) return false;
      if (inventoryFilter === 'draft' && String(p.status) === 'active') return false;
      if (!q) return true;
      return (
        String(p.sku).toLowerCase().includes(q) ||
        String(p.name).toLowerCase().includes(q) ||
        String(p.category).toLowerCase().includes(q)
      );
    });
  }, [products, inventoryQuery, inventoryFilter]);

  if (!isPrivileged) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-16 text-center space-y-5">
        <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-md border border-[#D6C19A] bg-[#17243A] text-[#D6C19A]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="font-display text-3xl font-semibold text-[#17243A]">
          Private Astra Control Gateway
        </h1>
        <p className="text-sm text-[#66615A]">
          Astra controls the storefront, multi-agent swarm, finance ledgers, and social channels privately. Access is strictly locked behind Owner/Admin credentials and MFA verification.
          {user && user.mfa_enabled === 1 && user.mfa_verified !== 1
            ? ' Complete your MFA challenge in Account & MFA to unlock this console.'
            : ' Sign in with an authorized Owner or Admin account to continue.'}
        </p>
        <button
          type="button"
          onClick={onOpenAccountModal}
          className="rounded-md bg-[#17243A] px-5 py-2.5 text-sm font-semibold text-[#F7F5F0] hover:bg-[#0F1A2C] cursor-pointer"
        >
          Open Account & MFA
        </button>
      </section>
    );
  }

  const exportCsvReport = () => {
    const headers = [
      'Order Number',
      'Customer',
      'District',
      'Status',
      'Payment',
      'Subtotal BDT',
      'Discount BDT',
      'Delivery BDT',
      'Total BDT',
      'Courier',
      'Tracking',
      'Created At',
    ];
    const lines = [
      headers.join(','),
      ...orders.map((o) =>
        [
          o.order_number,
          `"${String(o.customer_name || '').replace(/"/g, '""')}"`,
          `"${String(o.district || '').replace(/"/g, '""')}"`,
          o.order_status,
          o.payment_method,
          o.subtotal_bdt,
          o.discount_bdt,
          o.delivery_fee_bdt,
          o.total_bdt,
          `"${String(o.courier_partner || '').replace(/"/g, '""')}"`,
          `"${String(o.tracking_code || '').replace(/"/g, '""')}"`,
          o.created_at,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `swapnokutheir-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrimaryTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    e.preventDefault();
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % PRIMARY_TABS.length;
    if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + PRIMARY_TABS.length) % PRIMARY_TABS.length;
    if (e.key === 'Home') nextIdx = 0;
    if (e.key === 'End') nextIdx = PRIMARY_TABS.length - 1;
    const nextTab = PRIMARY_TABS[nextIdx];
    setActiveTab(nextTab.id);
    document.getElementById(`astra-tab-${nextTab.id}`)?.focus();
  };

  const getTabMetaSuffix = (tabId: ControlCenterTab): string | null => {
    if (tabId === 'overview' && totalActionableApprovals > 0) {
      return `${totalActionableApprovals}`;
    }
    if (tabId === 'inventory' && lowStockProducts.length > 0) {
      return `${lowStockProducts.length} low`;
    }
    if (tabId === 'campaigns') {
      const draftCount = contentDrafts.filter((d) => d.status === 'draft').length;
      if (draftCount > 0) return `${draftCount}`;
    }
    if (tabId === 'integrations' && integrations.length > 0) {
      return `${integrations.length}`;
    }
    return null;
  };

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8 space-y-6 text-[#20201E]">
      {/* Dark Navy Control Center Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 rounded-xl bg-[#17243A] p-6 text-[#F7F5F0] shadow-sm">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
            Private Owner &amp; Executive Ecosystem
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#F7F5F0]">
            Astra Unified Control Center
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#B8AA96] font-mono-tabular">
          <span>
            {user?.email} · {user?.role} · MFA Verified
          </span>
          <button
            type="button"
            onClick={() => setGuidelinesOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#D6C19A]/45 bg-[#D6C19A]/15 px-3 py-1.5 font-sans text-xs font-semibold text-[#D6C19A] hover:bg-[#D6C19A] hover:text-[#0F1A2C] whitespace-nowrap transition-colors cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Admin Guidelines</span>
          </button>
          <a
            href="/ADMIN_GUIDELINES.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/15 bg-[#0F1A2C] px-3 py-1.5 font-sans text-xs font-medium text-[#F7F5F0] hover:border-[#D6C19A] whitespace-nowrap transition-colors"
          >
            <span>ADMIN_GUIDELINES.md</span>
            <ExternalLink className="h-3 w-3 text-[#D6C19A]" />
          </a>
          <a
            href="/USER_MANUAL.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/15 bg-[#0F1A2C] px-3 py-1.5 font-sans text-xs font-medium text-[#F7F5F0] hover:border-[#D6C19A] whitespace-nowrap transition-colors"
          >
            <span>USER_MANUAL.md</span>
            <ExternalLink className="h-3 w-3 text-[#D6C19A]" />
          </a>
          <button
            type="button"
            onClick={() => navigateTo('/admin/pipeline-test')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#D6C19A]/40 bg-[#D6C19A]/10 px-3 py-1.5 font-sans text-xs font-semibold text-[#D6C19A] hover:bg-[#D6C19A]/20 whitespace-nowrap transition-colors cursor-pointer"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Pipeline Test (/admin/pipeline-test)</span>
          </button>
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            disabled={loading}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/15 bg-[#0F1A2C] px-3 py-1.5 font-sans text-xs font-medium text-[#F7F5F0] hover:border-[#D6C19A] disabled:opacity-50 whitespace-nowrap transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#D6C19A] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {guidelinesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Astra Admin Dashboard Guidelines"
          className="rounded-xl border border-[#D6C19A]/45 bg-[#FFFFFF] p-5 sm:p-6 shadow-md space-y-4 text-xs text-[#20201E]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E3DA] pb-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B88940]">
                Documentation · ADMIN_GUIDELINES.md
              </p>
              <h2 className="text-base font-semibold text-[#17243A]">
                AstraAdminCenter Operations, Order Tracking, Campaigns &amp; SEO Guide
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <a
                href="/ADMIN_GUIDELINES.md"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded bg-[#17243A] px-3 py-1.5 font-semibold text-[#F7F5F0] hover:bg-[#0F1A2C]"
              >
                <span>Open Full Markdown</span>
                <ExternalLink className="h-3.5 w-3.5 text-[#D6C19A]" />
              </a>
              <button
                type="button"
                onClick={() => setGuidelinesOpen(false)}
                className="rounded border border-[#E8E3DA] px-2.5 py-1.5 text-[#66615A] hover:text-[#20201E] cursor-pointer"
                aria-label="Close Admin Guidelines"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 leading-relaxed">
            <div className="rounded-lg border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-2">
              <h3 className="font-semibold text-[#17243A]">1. Order Management &amp; Tracking</h3>
              <ul className="space-y-1 text-[#66615A]">
                <li>• Go to <strong>Overview → Orders</strong> to inspect all <code className="font-mono-tabular">SK-2026-XXXX</code> orders.</li>
                <li>• Transition status across <strong>confirmed → packed → shipped → delivered</strong> (or <strong>cancelled</strong>).</li>
                <li>• Select <strong>Pathao / Steadfast / RedX</strong>, enter Consignment Code, and click <strong>Save Dispatch</strong> (<code className="font-mono-tabular">PATCH /api/v1/admin/orders/:id</code>).</li>
                <li>• Updates sync immediately to customer <strong>/track-order</strong> with privacy masking until last-4 phone verification.</li>
              </ul>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('overview');
                  setOverviewSubTab('orders');
                  setGuidelinesOpen(false);
                }}
                className="text-[11px] font-semibold text-[#B88940] underline cursor-pointer"
              >
                Jump to Overview → Orders →
              </button>
            </div>

            <div className="rounded-lg border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-2">
              <h3 className="font-semibold text-[#17243A]">2. Campaign Studio &amp; Promos</h3>
              <ul className="space-y-1 text-[#66615A]">
                <li>• Use <strong>Campaigns → Studio</strong> to upload bilingual ads/banners, desktop/mobile hero videos, or generate AI campaign drafts.</li>
                <li>• Manage Facebook, Instagram &amp; WhatsApp engagement under <strong>Campaigns → Social</strong>.</li>
                <li>• Issue server-validated percentage or BDT coupons under <strong>Campaigns → Promos</strong>.</li>
              </ul>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('campaigns');
                  setCampaignsSubTab('studio');
                  setGuidelinesOpen(false);
                }}
                className="text-[11px] font-semibold text-[#B88940] underline cursor-pointer"
              >
                Jump to Campaigns → Studio →
              </button>
            </div>

            <div className="rounded-lg border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-2">
              <h3 className="font-semibold text-[#17243A]">3. SEO, CMS &amp; Brand Governance</h3>
              <ul className="space-y-1 text-[#66615A]">
                <li>• Configure Homepage Meta Title/Description, HQ address, Lat/Lng &amp; WhatsApp under <strong>Campaigns → CMS</strong> (<code className="font-mono-tabular">PUT /api/v1/admin/seo-settings</code>).</li>
                <li>• Category (<code className="font-mono-tabular">/category/:slug</code>) and Product (<code className="font-mono-tabular">/product/:slug</code>) pages inject dynamic Schema.org JSON-LD, OG &amp; Twitter meta automatically.</li>
                <li>• Update executive cards (<code className="font-mono-tabular">/chairman</code>, <code className="font-mono-tabular">/managing-director</code>) inside CMS Section 4.</li>
              </ul>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('campaigns');
                  setCampaignsSubTab('cms');
                  setGuidelinesOpen(false);
                }}
                className="text-[11px] font-semibold text-[#B88940] underline cursor-pointer"
              >
                Jump to Campaigns → CMS &amp; SEO →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Astra Command Bar */}
      <form onSubmit={sendAstraCommand} className="rounded-lg border border-[#E8E3DA] bg-[#FFFFFF] p-4 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder='Command Astra (e.g. "Astra, identify low-stock products", "Astra, draft an Instagram Reel caption for Jamdani Panjabi")'
            className="flex-1 min-h-[42px] rounded-md border border-[#E8E3DA] bg-[#F7F5F0] px-4 py-2 text-sm text-[#20201E] placeholder:text-[#66615A]/70 focus:border-[#17243A] focus-visible:outline-2 focus-visible:outline-[#17243A]"
          />
          <button
            type="submit"
            disabled={planning || !command.trim()}
            className="min-h-[42px] whitespace-nowrap shrink-0 rounded-md bg-[#17243A] px-5 py-2 text-sm font-semibold text-[#F7F5F0] hover:bg-[#0F1A2C] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {planning ? 'Astra Planning...' : 'Dispatch to Astra'}
          </button>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] text-[#66615A]">
          {[
            'Astra, identify low-stock products',
            'Astra, prepare accounting ledger summary',
            'Astra, generate Facebook showcase draft',
            'Astra, prepare a promotional campaign',
            'Astra, review pending vendor applications',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCommand(preset)}
              className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1 hover:border-[#17243A] hover:text-[#17243A] text-left transition-colors cursor-pointer"
            >
              {preset}
            </button>
          ))}
        </div>
        {astraFeedback && <p className="text-xs font-medium text-[#32856A]">{astraFeedback}</p>}
      </form>

      {err && <p className="text-sm font-medium text-[#C75B55]">{err}</p>}
      {loading && !workspace && <p className="text-sm text-[#66615A]">Loading private control center...</p>}

      {/* Primary Control Center Dark Navy Tab Rail + Pure White Workspace */}
      <div>
        <div
          role="tablist"
          aria-label="Astra Control Center Sections"
          className="flex items-center gap-1 overflow-x-auto rounded-t-xl bg-[#17243A] px-3 pt-2"
        >
          {PRIMARY_TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            const suffix = getTabMetaSuffix(tab.id);
            return (
              <button
                key={tab.id}
                id={`astra-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`astra-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handlePrimaryTabKeyDown(e, idx)}
                className={`inline-flex min-h-[46px] shrink-0 items-center gap-2 rounded-t-md border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#D6C19A] cursor-pointer ${
                  selected
                    ? 'border-[#D6C19A] text-[#D6C19A] bg-[#0F1A2C]'
                    : 'border-transparent text-[#B8AA96] hover:text-[#F7F5F0] hover:bg-white/[0.05]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${selected ? 'text-[#D6C19A]' : 'text-[#B8AA96]'}`} />
                <span>{tab.label}</span>
                {suffix && (
                  <span className="font-mono-tabular text-[11px] text-[#D6C19A]">
                    ({suffix})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Active Tab Workspace Panel */}
        <div
          id={`astra-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`astra-tab-${activeTab}`}
          className="rounded-b-xl border border-t-0 border-[#E8E3DA] bg-[#FFFFFF] p-5 sm:p-6 min-h-[540px] shadow-xs"
        >
          {activeTab === 'astra_studio' && (
            <AstraIntelligenceStudio
              studioAgents={agents}
              channels={channels}
              products={products}
              onRefreshParent={() => {
                void loadWorkspace();
                onCatalogueChanged();
              }}
            />
          )}

          {/* ========================================================= */}
          {/* TAB 1: OVERVIEW                                           */}
          {/* ========================================================= */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E3DA] pb-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#20201E]">Overview &amp; Operations</h2>
                  <p className="text-xs text-[#66615A]">
                    Revenue telemetry, order fulfillment dispatch, double-entry accounts, buyer directory, and AI agent approvals.
                  </p>
                </div>
                <div className="inline-flex flex-wrap gap-1 rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-1">
                  {(
                    [
                      { id: 'executive', label: 'Executive Summary' },
                      { id: 'orders', label: `Orders (${orders.length})` },
                      { id: 'finance', label: 'Finance & Ledger' },
                      { id: 'customers', label: `Users & RBAC (${customers.length})` },
                      {
                        id: 'lisa',
                        label: `LISA AI & Inquiries (${inquiries.filter((i) => i.status !== 'resolved').length})`,
                      },
                      {
                        id: 'agents',
                        label:
                          pendingApprovals.length > 0
                            ? `AI Agents (${pendingApprovals.length} pending)`
                            : `AI Agents (${agents.length})`,
                      },
                    ] as Array<{ id: OverviewSubTab; label: string }>
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setOverviewSubTab(sub.id)}
                      className={`min-h-[36px] rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        overviewSubTab === sub.id
                          ? 'bg-[#17243A] text-[#F7F5F0] font-semibold'
                          : 'text-[#66615A] hover:text-[#17243A]'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>

              {overviewSubTab === 'executive' && (
                <div className="space-y-6">
                  {/* Top KPI Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono-tabular">
                    <button
                      type="button"
                      onClick={() => setOverviewSubTab('orders')}
                      className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 text-left hover:border-[#D6C19A]/50 transition-colors cursor-pointer"
                    >
                      <span className="font-sans text-xs text-[#66615A]">Verified Orders</span>
                      <div className="mt-1 text-2xl font-semibold text-[#20201E]">{overview.totalOrders ?? 0}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOverviewSubTab('finance')}
                      className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 text-left hover:border-[#D6C19A]/50 transition-colors cursor-pointer"
                    >
                      <span className="font-sans text-xs text-[#66615A]">Gross Sales (BDT)</span>
                      <div className="mt-1 text-2xl font-semibold text-[#B88940]">
                        {(overview.grossSalesBdt ?? 0).toLocaleString()}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOverviewSubTab('agents')}
                      className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 text-left hover:border-[#D6C19A]/50 transition-colors cursor-pointer"
                    >
                      <span className="font-sans text-xs text-[#66615A]">Active Agents</span>
                      <div className="mt-1 text-2xl font-semibold text-[#20201E]">{agents.length}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOverviewSubTab('agents')}
                      className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 text-left hover:border-[#D6C19A]/50 transition-colors cursor-pointer"
                    >
                      <span className="font-sans text-xs text-[#66615A]">Pending Approvals</span>
                      <div className="mt-1 text-2xl font-semibold text-[#C75B55]">{totalActionableApprovals}</div>
                    </button>
                  </div>

                  {/* Operational Signals */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-y border-[#E8E3DA] py-4 text-xs text-[#66615A]">
                    <div className="space-y-1.5">
                      <p>
                        Low-stock SKUs (&le; 10 units):{' '}
                        <span className="text-[#20201E] font-mono-tabular">
                          {lowStockProducts.map((p) => `${String(p.sku)} (${String(p.stock_qty)})`).join(', ') || 'None'}
                        </span>
                      </p>
                      <p>
                        Social &amp; Messaging Channels Registered:{' '}
                        <span className="text-[#20201E]">
                          {channels.length} ({channels.map((c) => String(c.platform)).join(', ')})
                        </span>
                        <span className="mx-2 text-[#B8AA96]" aria-hidden="true">·</span>
                        <span>Scheduled Cloud Jobs: {jobs.length} active</span>
                      </p>
                    </div>
                    {lowStockProducts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('inventory');
                          setInventorySubTab('stock');
                          setInventoryFilter('low');
                        }}
                        className="shrink-0 text-xs font-medium text-[#B88940] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Restock Low SKUs →
                      </button>
                    )}
                  </div>

                  {engagement && (
                    <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#20201E]">
                          Meta, Instagram &amp; WhatsApp Live Channel Telemetry
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('campaigns');
                            setCampaignsSubTab('social');
                          }}
                          className="text-[#B88940] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Open Campaigns &amp; Social Hub →
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular">
                        <div>
                          <span className="text-[#66615A] block font-sans">Graph Live</span>
                          <span className="text-sm font-semibold text-[#20201E]">
                            {engagement.summary.liveConnectedPlatforms}/{engagement.summary.totalPlatforms}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#66615A] block font-sans">Inbound Webhooks</span>
                          <span className="text-sm font-semibold text-[#20201E]">{engagement.summary.totalInbound}</span>
                        </div>
                        <div>
                          <span className="text-[#66615A] block font-sans">Dispatched / Queued</span>
                          <span className="text-sm font-semibold text-[#B88940]">
                            {engagement.summary.totalOutboundLive} / {engagement.summary.totalOutboundQueued}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#66615A] block font-sans">Published Campaigns</span>
                          <span className="text-sm font-semibold text-[#20201E]">{engagement.summary.totalPublishedPosts}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {analytics && (
                    <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E3DA] pb-3">
                        <div>
                          <span className="font-semibold text-[#20201E]">Sales Reports &amp; Storefront Analytics</span>
                          <span className="ml-2 font-mono-tabular text-[#B88940]">
                            Avg Order: BDT {analytics.summary.avgOrderValueBdt.toLocaleString()} ·{' '}
                            {analytics.summary.totalInventoryUnits} units in stock
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={exportCsvReport}
                          className="rounded border border-[#E8E3DA] px-3 py-1.5 text-[11px] font-medium text-[#20201E] hover:border-[#D6C19A] cursor-pointer whitespace-nowrap"
                        >
                          Export Orders CSV
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <div className="font-medium text-[#66615A]">Revenue by Category</div>
                          {analytics.revenueByCategory.length === 0 ? (
                            <p className="text-[#66615A]">No category sales recorded yet.</p>
                          ) : (
                            analytics.revenueByCategory.map((c) => {
                              const maxRev = Math.max(...analytics.revenueByCategory.map((x) => x.revenueBdt), 1);
                              const pct = Math.max(8, Math.round((c.revenueBdt / maxRev) * 100));
                              return (
                                <div key={c.category} className="space-y-1 font-mono-tabular">
                                  <div className="flex justify-between text-[11px]">
                                    <span className="font-sans text-[#20201E]">
                                      {c.category} ({c.units})
                                    </span>
                                    <span className="text-[#B88940]">BDT {c.revenueBdt.toLocaleString()}</span>
                                  </div>
                                  <div className="h-1.5 rounded bg-[#E8E3DA] overflow-hidden">
                                    <div className="h-full bg-[#17243A]" style={{ width: `${pct}%` }} />
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>

                        <div className="space-y-2">
                          <div className="font-medium text-[#66615A]">Delivery Districts &amp; Payment Mix</div>
                          <div className="space-y-1.5 font-mono-tabular">
                            {analytics.ordersByDistrict.map((d) => (
                              <div key={d.district} className="flex justify-between rounded border border-[#E8E3DA] px-2.5 py-1.5">
                                <span className="font-sans text-[#20201E]">
                                  {d.district} ({d.count} orders)
                                </span>
                                <span className="text-[#B88940]">BDT {d.totalBdt.toLocaleString()}</span>
                              </div>
                            ))}
                            {analytics.paymentMix.map((pm) => (
                              <div key={pm.method} className="flex justify-between text-[11px] text-[#66615A] px-1">
                                <span>Payment: {pm.method.toUpperCase()}</span>
                                <span>
                                  {pm.count}x · BDT {pm.totalBdt.toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {overviewSubTab === 'orders' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#20201E]">
                        Orders &amp; Courier Dispatch ({orders.length})
                      </h3>
                      <p className="text-[11px] text-[#66615A]">
                        Assigned Agent: <span className="font-mono-tabular text-[#B88940]">orders</span> ·{' '}
                        <button
                          type="button"
                          onClick={() => setActiveTab('astra_studio')}
                          className="text-[#17243A] underline hover:text-[#B88940] cursor-pointer"
                        >
                          Open in ASTRA Studio →
                        </button>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={exportCsvReport}
                      className="rounded border border-[#E8E3DA] px-3 py-1.5 text-xs font-medium text-[#20201E] hover:border-[#D6C19A] cursor-pointer whitespace-nowrap"
                    >
                      Export Orders CSV
                    </button>
                  </div>
                  {orderNotice && <p className="text-xs text-[#B88940]">{orderNotice}</p>}
                  {orders.length === 0 ? (
                    <p className="text-xs text-[#66615A]">
                      No orders placed yet. Place an order from the storefront bag to inspect it here.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {orders.map((o) => {
                        const ordId = String(o.id);
                        const draft = courierDrafts[ordId] || {
                          partner: String(o.courier_partner || ''),
                          code: String(o.tracking_code || ''),
                        };
                        return (
                          <div key={ordId} className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5 text-xs font-mono-tabular space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="text-[#B88940] font-semibold">{String(o.order_number)}</div>
                                <div className="font-sans text-[#66615A]">
                                  {String(o.customer_name)} · {String(o.district)}
                                </div>
                              </div>
                              <div>
                                BDT {Number(o.total_bdt).toLocaleString()} ({String(o.payment_method)})
                              </div>
                              <select
                                value={String(o.order_status)}
                                onChange={(e) => void handleOrderStatus(ordId, e.target.value, draft.partner, draft.code)}
                                className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#20201E]"
                              >
                                <option value="confirmed">confirmed</option>
                                <option value="packed">packed</option>
                                <option value="shipped">shipped</option>
                                <option value="delivered">delivered</option>
                                <option value="cancelled">cancelled</option>
                              </select>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 border-t border-[#E8E3DA] pt-2 font-sans">
                              <input
                                value={draft.partner}
                                onChange={(e) =>
                                  setCourierDrafts((prev) => ({
                                    ...prev,
                                    [ordId]: { ...draft, partner: e.target.value },
                                  }))
                                }
                                placeholder="Courier (Pathao / Steadfast / RedX)"
                                className="flex-1 min-w-[160px] rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#20201E]"
                              />
                              <div className="flex items-center gap-1">
                                {['Pathao', 'Steadfast', 'RedX'].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() =>
                                      setCourierDrafts((prev) => ({
                                        ...prev,
                                        [ordId]: { ...draft, partner: preset },
                                      }))
                                    }
                                    className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2 py-1 text-[10px] text-[#66615A] hover:border-[#D6C19A] hover:text-[#17243A]"
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                              <input
                                value={draft.code}
                                onChange={(e) =>
                                  setCourierDrafts((prev) => ({
                                    ...prev,
                                    [ordId]: { ...draft, code: e.target.value },
                                  }))
                                }
                                placeholder="Consignment Tracking Code"
                                className="flex-1 min-w-[160px] rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-mono-tabular text-[#20201E]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void handleOrderStatus(ordId, String(o.order_status), draft.partner, draft.code)
                                }
                                className="rounded border border-[#D6C19A]/50 px-3 py-1.5 text-xs font-medium text-[#B88940] hover:bg-[#D6C19A]/10 cursor-pointer whitespace-nowrap"
                              >
                                Save Dispatch
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {overviewSubTab === 'finance' && (
                <div className="space-y-5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#20201E]">Accounts &amp; Finance Management Agent</h3>
                      <p className="text-[#66615A]">
                        Double-entry revenue, COGS, courier, ad spend &amp; reconciliation ledger synced with orders.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleReconcileAccounts}
                      disabled={reconciling}
                      className="rounded bg-[#17243A] px-3.5 py-2 font-semibold text-[#F7F5F0] hover:bg-[#17243A] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {reconciling ? 'Auditing Ledger...' : 'Run Accounts Agent Audit'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono-tabular">
                    <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5">
                      <span className="font-sans text-[#66615A]">Verified Order Sales</span>
                      <div className="mt-1 text-lg font-semibold">BDT {(overview.grossSalesBdt ?? 0).toLocaleString()}</div>
                    </div>
                    <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5">
                      <span className="font-sans text-[#66615A]">Ledger Credits</span>
                      <div className="mt-1 text-lg font-semibold text-[#32856A]">
                        BDT {(accountingSummary.totalCreditsBdt ?? 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5">
                      <span className="font-sans text-[#66615A]">Ledger Debits</span>
                      <div className="mt-1 text-lg font-semibold text-[#C75B55]">
                        BDT {(accountingSummary.totalDebitsBdt ?? 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5">
                      <span className="font-sans text-[#66615A]">Net Position</span>
                      <div className="mt-1 text-lg font-semibold text-[#B88940]">
                        BDT {(accountingSummary.netLedgerBdt ?? 0).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {acctReport && (
                    <div className="rounded-md border border-[#D6C19A]/40 bg-[#F7F5F0] p-4 space-y-2">
                      <div className="font-semibold text-[#B88940]">Accounts Agent Audit Summary</div>
                      <p className="text-[#20201E] leading-relaxed">{acctReport.summary}</p>
                      {acctReport.recommendations && acctReport.recommendations.length > 0 && (
                        <ul className="list-disc pl-4 text-[#66615A] space-y-1">
                          {acctReport.recommendations.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleAddLedgerEntry} className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-3">
                    <div className="font-semibold text-[#20201E]">Record New Accounting Ledger Entry</div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <select
                        value={acctType}
                        onChange={(e) => setAcctType(e.target.value as typeof acctType)}
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-2"
                      >
                        <option value="operating_expense">Operating Expense</option>
                        <option value="marketing_spend">Marketing Spend</option>
                        <option value="cogs">COGS / Production</option>
                        <option value="delivery_cost">Courier Cost</option>
                        <option value="sale">Manual Sale</option>
                        <option value="adjustment">Capital / Adjustment</option>
                      </select>
                      <select
                        value={acctDirection}
                        onChange={(e) => setAcctDirection(e.target.value as 'credit' | 'debit')}
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-2"
                      >
                        <option value="debit">Debit (Outflow)</option>
                        <option value="credit">Credit (Inflow)</option>
                      </select>
                      <input
                        required
                        type="number"
                        min={1}
                        value={acctAmount}
                        onChange={(e) => setAcctAmount(e.target.value)}
                        placeholder="Amount (BDT)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-2 font-mono-tabular"
                      />
                      <input
                        required
                        value={acctCategory}
                        onChange={(e) => setAcctCategory(e.target.value)}
                        placeholder="Account Category"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-2"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        required
                        value={acctNotes}
                        onChange={(e) => setAcctNotes(e.target.value)}
                        placeholder="Voucher / Narration (e.g. Dhaka Courier Weekly Settlement)"
                        className="flex-1 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-2"
                      />
                      <button type="submit" className="rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] cursor-pointer">
                        Record
                      </button>
                    </div>
                  </form>

                  <div className="space-y-1.5 max-h-60 overflow-y-auto font-mono-tabular">
                    {accountingEntries.map((ae) => (
                      <div
                        key={String(ae.id)}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E8E3DA] bg-[#F7F5F0] px-3 py-2"
                      >
                        <div>
                          <span className={ae.direction === 'credit' ? 'text-[#32856A]' : 'text-[#C75B55]'}>
                            {ae.direction === 'credit' ? '+' : '-'}BDT {Number(ae.amount_bdt).toLocaleString()}
                          </span>
                          <span className="ml-2 font-sans text-[#20201E]">{String(ae.account_category)}</span>
                          <span className="ml-2 font-sans text-[#66615A]">{String(ae.notes)}</span>
                        </div>
                        <span className="text-[11px] text-[#66615A]">{String(ae.created_at).slice(0, 10)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {overviewSubTab === 'customers' && (
                <div className="space-y-6">
                  <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#20201E]">
                        Swapno Kutheir (স্বপ্নকুঠির) Flagship Storefront
                      </span>
                      <span className="text-[#B88940] font-mono-tabular">
                        https://swapsnokutheir.com · Men-First · Public Facing
                      </span>
                    </div>
                    <p className="text-[#66615A]">
                      Public visitors on swapsnokutheir.com see Catalogue, Complete the Look, Virtual Try-On, and LIZA Live Voice. Astra Control stays strictly private behind Owner MFA.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#20201E]">
                        Buyers, Staff &amp; Role-Based Access Control ({customers.length})
                      </h3>
                      {roleNotice && <span className="text-xs text-[#B88940]">{roleNotice}</span>}
                    </div>
                    <div className="overflow-x-auto rounded-md border border-[#E8E3DA] bg-[#F7F5F0]">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#E8E3DA] text-[#66615A]">
                            <th className="py-2.5 px-4">User ID</th>
                            <th className="py-2.5 px-4">Name</th>
                            <th className="py-2.5 px-4">Email</th>
                            <th className="py-2.5 px-4">Phone &amp; OTP</th>
                            <th className="py-2.5 px-4">Credit Wallet</th>
                            <th className="py-2.5 px-4">Assigned Role</th>
                            <th className="py-2.5 px-4">MFA</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/6">
                          {customers.map((c) => (
                            <tr key={String(c.id)}>
                              <td className="py-2.5 px-4 font-mono-tabular text-[11px] text-[#B88940]">
                                {String(c.id)}
                              </td>
                              <td className="py-2.5 px-4">{String(c.name)}</td>
                              <td className="py-2.5 px-4 font-mono-tabular text-[#66615A]">{String(c.email)}</td>
                              <td className="py-2.5 px-4 font-mono-tabular">
                                {c.phone ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <span>{String(c.phone)}</span>
                                    <span
                                      className={`rounded border px-1.5 py-0.5 text-[10px] uppercase ${
                                        c.phone_verified === 1
                                          ? 'border-[#32856A]/40 text-[#32856A]'
                                          : 'border-[#E8E3DA] text-[#66615A]'
                                      }`}
                                    >
                                      {c.phone_verified === 1 ? 'Verified' : 'Unverified'}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-[#66615A]/60">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 font-mono-tabular text-[#B88940]">
                                BDT {Number(c.credit_balance_bdt || 0).toLocaleString()}
                              </td>
                              <td className="py-2.5 px-4">
                                <select
                                  value={String(c.role)}
                                  disabled={String(c.id) === user?.id}
                                  onChange={(e) => void handleAssignUserRole(String(c.id), e.target.value as UserRole)}
                                  className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2 py-1 text-[11px] text-[#B88940] uppercase disabled:opacity-60"
                                >
                                  <option value="customer">customer</option>
                                  <option value="vendor">vendor</option>
                                  <option value="affiliate">affiliate</option>
                                  <option value="support">support</option>
                                  <option value="content_manager">content_manager</option>
                                  <option value="sales_manager">sales_manager</option>
                                  <option value="manager">manager</option>
                                  <option value="admin">admin</option>
                                  <option value="managing_director">managing_director</option>
                                  <option value="owner">owner</option>
                                </select>
                              </td>
                              <td className="py-2.5 px-4">{c.mfa_enabled === 1 ? 'Enforced' : 'Optional'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {overviewSubTab === 'lisa' && (
                <div className="space-y-6 text-xs">
                  {/* 1. LISA AI Control Center Configuration */}
                  <form
                    onSubmit={handleSaveLisaSettings}
                    className="rounded-md border border-[#D6C19A]/35 bg-[#F7F5F0] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[#B88940]">
                          LISA AI Control Center (Chat, Live Voice &amp; Automated Assistance)
                        </h3>
                        <p className="text-[11px] text-[#66615A]">
                          Govern LISA&apos;s live status, bilingual instructions, business hours, knowledge sources, and human escalation behavior.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5 text-xs text-[#20201E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lisaEnabled}
                          onChange={(e) => setLisaEnabled(e.target.checked)}
                          className="accent-[#D8C6A5]"
                        />
                        <span>{lisaEnabled ? 'LISA Active' : 'LISA Paused'}</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block mb-1 text-[#66615A]">Assistant Display Name</label>
                        <input
                          value={lisaDisplayName}
                          onChange={(e) => setLisaDisplayName(e.target.value)}
                          className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        />
                      </div>
                      <div>
                        <label className="block mb-1 text-[#66615A]">Operating Hours</label>
                        <input
                          value={lisaBusinessHours}
                          onChange={(e) => setLisaBusinessHours(e.target.value)}
                          className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block mb-1 text-[#66615A]">Brand Personality &amp; Tone</label>
                      <textarea
                        rows={2}
                        value={lisaPersonality}
                        onChange={(e) => setLisaPersonality(e.target.value)}
                        className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                    </div>

                    <div>
                      <label className="block mb-1 text-[#66615A]">Sales &amp; Styling Instructions</label>
                      <textarea
                        rows={2}
                        value={lisaSalesInstructions}
                        onChange={(e) => setLisaSalesInstructions(e.target.value)}
                        className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                    </div>

                    <div>
                      <label className="block mb-1 text-[#66615A]">Escalation Rules (Human Desk &amp; B2B Inquiries)</label>
                      <textarea
                        rows={2}
                        value={lisaEscalationRules}
                        onChange={(e) => setLisaEscalationRules(e.target.value)}
                        className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-4 border-t border-[#E8E3DA] pt-3">
                      <span className="text-[#66615A] font-medium">Knowledge Grounding:</span>
                      {(
                        [
                          ['products', 'Products & GSM'],
                          ['bundles', 'Look Bundles'],
                          ['policies', 'Shipping & Returns'],
                          ['faqs', 'FAQs'],
                          ['companyLeadership', 'Company & Leadership Cards'],
                        ] as const
                      ).map(([k, label]) => (
                        <label key={k} className="inline-flex items-center gap-1.5 text-[#20201E] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lisaKnowledge[k]}
                            onChange={(e) => setLisaKnowledge((prev) => ({ ...prev, [k]: e.target.checked }))}
                            className="accent-[#D8C6A5]"
                          />
                          {label}
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E3DA] pt-3">
                      <label className="inline-flex items-center gap-2 text-[#20201E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lisaAbandonedCart}
                          onChange={(e) => setLisaAbandonedCart(e.target.checked)}
                          className="accent-[#D8C6A5]"
                        />
                        <span>Enable Opt-in Saved Bag &amp; WhatsApp Recovery at Checkout</span>
                      </label>
                      <button
                        type="submit"
                        disabled={savingLisa}
                        className="rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] hover:bg-[#17243A] disabled:opacity-50 cursor-pointer"
                      >
                        {savingLisa ? 'Saving...' : 'Save LISA AI Settings'}
                      </button>
                    </div>
                    {lisaNotice && <p className="text-[#B88940]">{lisaNotice}</p>}
                  </form>

                  {/* 2. Customer, Business (B2B), LISA Escalation & Saved Cart Inquiries Queue */}
                  <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#20201E]">
                        Customer Inquiries, B2B Requests &amp; LISA Escalations ({inquiries.length})
                      </h3>
                      <div className="inline-flex flex-wrap gap-1">
                        {(['all', 'open', 'handover_requested', 'in_progress', 'resolved'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setInquiriesFilter(st)}
                            className={`rounded px-2.5 py-1 text-[11px] uppercase cursor-pointer ${
                              inquiriesFilter === st
                                ? 'bg-[#17243A] text-[#F7F5F0] font-semibold'
                                : 'border border-[#E8E3DA] text-[#66615A]'
                            }`}
                          >
                            {st.replace('_', ' ')}
                          </button>
                        ))}
                      </div>
                    </div>
                    {inquiryNotice && <p className="text-[#B88940]">{inquiryNotice}</p>}

                    {inquiries.filter((i) => inquiriesFilter === 'all' || i.status === inquiriesFilter).length === 0 ? (
                      <p className="text-[#66615A]">No matching inquiries or LISA escalations.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {inquiries
                          .filter((i) => inquiriesFilter === 'all' || i.status === inquiriesFilter)
                          .map((inq) => (
                            <div
                              key={inq.id}
                              className="rounded border border-[#E8E3DA] bg-[#FFFFFF] p-3.5 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded border border-[#D6C19A]/40 bg-[#D6C19A]/10 px-2 py-0.5 font-mono-tabular text-[10px] uppercase text-[#B88940]">
                                    {inq.inquiry_type.replace('_', ' ')}
                                  </span>
                                  <span className="font-semibold text-[#20201E]">{inq.name}</span>
                                  <span className="font-mono-tabular text-[#B88940]">{inq.phone}</span>
                                  {inq.company_name && (
                                    <span className="text-[#66615A]">· {inq.company_name}</span>
                                  )}
                                </div>
                                <span className="font-mono-tabular text-[10px] text-[#66615A]">
                                  {inq.source_channel} · {inq.created_at.slice(0, 16).replace('T', ' ')}
                                </span>
                              </div>
                              <div className="font-medium text-[#20201E]">{inq.subject}</div>
                              <p className="text-[#66615A] whitespace-pre-wrap">{inq.message}</p>
                              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E8E3DA]">
                                <select
                                  value={inq.status}
                                  onChange={(e) =>
                                    void handleUpdateInquiry(
                                      inq.id,
                                      e.target.value as CustomerInquiry['status'],
                                      inquiryNotesDraft[inq.id] ?? inq.admin_notes ?? ''
                                    )
                                  }
                                  className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1 text-[11px] uppercase text-[#B88940]"
                                >
                                  <option value="open">open</option>
                                  <option value="handover_requested">handover_requested</option>
                                  <option value="in_progress">in_progress</option>
                                  <option value="resolved">resolved</option>
                                </select>
                                <input
                                  value={inquiryNotesDraft[inq.id] ?? inq.admin_notes ?? ''}
                                  onChange={(e) =>
                                    setInquiryNotesDraft((prev) => ({ ...prev, [inq.id]: e.target.value }))
                                  }
                                  placeholder="Internal staff follow-up notes..."
                                  className="flex-1 min-w-[180px] rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1 text-[11px] text-[#20201E]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateInquiry(
                                      inq.id,
                                      inq.status,
                                      inquiryNotesDraft[inq.id] ?? inq.admin_notes ?? ''
                                    )
                                  }
                                  className="rounded border border-[#D6C19A]/45 px-2.5 py-1 text-[11px] text-[#B88940] hover:bg-[#D6C19A]/15 cursor-pointer"
                                >
                                  Save Note
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {overviewSubTab === 'agents' && (
                <div className="space-y-6">
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-[#20201E]">
                      Owner Approval Queue ({plans.length})
                    </h3>
                    {plans.length === 0 ? (
                      <p className="text-xs text-[#66615A]">
                        No Astra execution plans yet. Dispatch a command above.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {plans.map((pl) => {
                          const parsed = JSON.parse(String(pl.plan_json || '{}'));
                          return (
                            <div key={String(pl.id)} className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 text-xs space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-[#B88940]">{String(pl.specialist_agent)}</span>
                                <span className="font-mono-tabular uppercase">
                                  Risk: {String(pl.risk_level)} · {String(pl.status)}
                                </span>
                              </div>
                              <div className="text-sm text-[#20201E]">&quot;{String(pl.instruction)}&quot;</div>
                              <div className="text-[#66615A]">{parsed.intentSummary}</div>
                              {pl.status === 'awaiting_approval' && (
                                <div className="flex gap-2 pt-2">
                                  <button
                                    type="button"
                                    onClick={() => handlePlanDecision(String(pl.id), 'execute')}
                                    className="inline-flex items-center gap-1 rounded bg-[#17243A] px-3 py-1.5 font-semibold text-[#F7F5F0] cursor-pointer"
                                  >
                                    <Check className="h-3.5 w-3.5" /> Approve &amp; Execute
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handlePlanDecision(String(pl.id), 'reject')}
                                    className="inline-flex items-center gap-1 rounded border border-[#C75B55]/60 px-3 py-1.5 text-[#C75B55] cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" /> Reject
                                  </button>
                                </div>
                              )}
                              {Array.isArray(parsed.proactiveSuggestions) && parsed.proactiveSuggestions.length > 0 && (
                                <div className="rounded border border-[#D6C19A]/30 bg-[#FFFFFF] p-2.5 text-[11px]">
                                  <div className="font-semibold text-[#B88940] mb-1">Proactive Next Suggestions</div>
                                  <ul className="list-disc pl-4 text-[#66615A] space-y-0.5">
                                    {parsed.proactiveSuggestions.map((sug: string, sIdx: number) => (
                                      <li key={sIdx}>{sug}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {Boolean(pl.execution_result_json) && (
                                <pre className="mt-2 max-h-36 overflow-auto rounded bg-[#FFFFFF] p-2 font-mono-tabular text-[11px] text-[#66615A]">
                                  {JSON.stringify(JSON.parse(String(pl.execution_result_json)), null, 2)}
                                </pre>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="border-t border-[#E8E3DA] pt-5 space-y-4">
                    <h3 className="text-sm font-semibold text-[#20201E]">
                      AI Agent Swarm Hierarchy ({agents.length} Sector Agents under ASTRA)
                    </h3>

                    <form onSubmit={handleDelegate} className="rounded-md border border-[#D6C19A]/35 bg-[#F7F5F0] p-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-[#B88940]">Delegate Task Directly to Any Sector Agent</div>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            {
                              id: 'coding',
                              label: 'Website Coding Agent',
                              prompt: 'Audit storefront checkout, API latency, and suggest UX or performance upgrades.',
                            },
                            {
                              id: 'finance',
                              label: 'Payment & Accounting Agent',
                              prompt: 'Reconcile COD, card, bKash/Nagad margins and suggest daily settlement checks.',
                            },
                            {
                              id: 'media_ads',
                              label: 'Video, Image & Ad Agent',
                              prompt: 'Design Redbud International post-shipment export-lot video reels & ad creatives without altering the hero video.',
                            },
                          ].map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setDelegateAgentId(preset.id);
                                setDelegatePrompt(preset.prompt);
                              }}
                              className="rounded border border-[#D6C19A]/35 bg-[#FFFFFF] px-2.5 py-1 text-[11px] text-[#B88940] hover:bg-[#D6C19A]/15 cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={delegateAgentId}
                          onChange={(e) => setDelegateAgentId(e.target.value)}
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        >
                          {agents.map((ag) => (
                            <option key={ag.id} value={ag.id}>
                              {ag.name}
                            </option>
                          ))}
                        </select>
                        <input
                          value={delegatePrompt}
                          onChange={(e) => setDelegatePrompt(e.target.value)}
                          placeholder="Specific instruction for the chosen sector agent..."
                          className="flex-1 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        />
                        <button
                          type="submit"
                          disabled={delegating || !delegatePrompt.trim()}
                          className="rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] disabled:opacity-50 cursor-pointer"
                        >
                          {delegating ? 'Running...' : 'Delegate'}
                        </button>
                      </div>
                      {delegateOutput && (
                        <div className="rounded border border-[#E8E3DA] bg-[#FFFFFF] p-3 space-y-2.5">
                          <div className="font-semibold text-[#B88940]">{delegateOutput.agentName}</div>
                          <p className="whitespace-pre-wrap text-[#20201E]">{delegateOutput.result}</p>
                          <ul className="text-[11px] text-[#66615A] list-disc pl-4">
                            {delegateOutput.stepsTaken.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ul>
                          {delegateOutput.proactiveSuggestions && delegateOutput.proactiveSuggestions.length > 0 && (
                            <div className="rounded border border-[#D6C19A]/35 bg-[#F7F5F0] p-2.5 space-y-1">
                              <div className="text-[11px] font-semibold text-[#B88940]">
                                Proactive &quot;Even Better&quot; Suggestions
                              </div>
                              <ul className="text-[11px] text-[#20201E] list-disc pl-4 space-y-0.5">
                                {delegateOutput.proactiveSuggestions.map((sug, sIdx) => (
                                  <li key={sIdx}>{sug}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </form>

                    {/* Daily Self-Learning Agent Memory Feed */}
                    <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-semibold text-[#B88940] uppercase tracking-wider">
                            Daily Self-Learning Memory Feed ({learnings.length})
                          </h4>
                          <p className="text-[11px] text-[#66615A]">
                            Observations &amp; Redbud International export-lot insights recorded automatically across LIZA &amp; Astra sessions.
                          </p>
                        </div>
                      </div>
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {learnings.map((lrn) => (
                          <div key={lrn.id} className="rounded border border-[#E8E3DA] bg-[#FFFFFF] p-3 text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-semibold text-[#B88940]">
                                [{lrn.agent_id}] {lrn.topic}
                              </span>
                              <span className="font-mono-tabular text-[#66615A]">
                                {lrn.created_at.slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>
                            <p className="text-[#20201E] text-[11px]">{lrn.observation}</p>
                            <p className="text-[#32856A] text-[11px]">
                              Next Suggestion: {lrn.proactive_suggestion}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {agents.map((ag) => (
                        <div key={ag.id} className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#20201E]">{ag.name}</span>
                            {ag.sector && <span className="font-mono-tabular text-[10px] text-[#B88940]">{ag.sector}</span>}
                          </div>
                          <div className="mt-1 text-[#66615A]">{ag.role}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 2: INVENTORY MANAGEMENT                               */}
          {/* ========================================================= */}
          {activeTab === 'inventory' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E3DA] pb-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#20201E]">Inventory Management</h2>
                  <p className="text-xs text-[#66615A]">
                    Monitor stock thresholds, restock SKUs, and publish garments.{' '}
                    <button
                      type="button"
                      onClick={() => setActiveTab('astra_studio')}
                      className="font-medium text-[#B88940] hover:underline cursor-pointer"
                    >
                      Upload / Update via ASTRA Studio Agents (catalogue · inventory) →
                    </button>
                  </p>
                </div>
                <div className="inline-flex flex-wrap gap-1 rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-1">
                  {(
                    [
                      { id: 'stock', label: `Stock & Alerts (${lowStockProducts.length} low)` },
                      { id: 'catalogue', label: `Product Catalogue (${products.length})` },
                      { id: 'vendors', label: `Vendors (${vendors.length})` },
                    ] as Array<{ id: InventorySubTab; label: string }>
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setInventorySubTab(sub.id)}
                      className={`min-h-[36px] rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        inventorySubTab === sub.id
                          ? 'bg-[#17243A] text-[#F7F5F0] font-semibold'
                          : 'text-[#66615A] hover:text-[#17243A]'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Inventory KPI Summary Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular text-xs">
                <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5">
                  <span className="font-sans text-[#66615A]">Total SKUs</span>
                  <div className="mt-1 text-xl font-semibold text-[#20201E]">{products.length}</div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5">
                  <span className="font-sans text-[#66615A]">Total Units Ready</span>
                  <div className="mt-1 text-xl font-semibold text-[#B88940]">{totalInventoryUnits.toLocaleString()}</div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5">
                  <span className="font-sans text-[#66615A]">Low Stock (&le; 10u)</span>
                  <div className="mt-1 text-xl font-semibold text-[#C75B55]">{lowStockProducts.length}</div>
                </div>
                <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5">
                  <span className="font-sans text-[#66615A]">Pending Vendors</span>
                  <div className="mt-1 text-xl font-semibold text-[#20201E]">{pendingVendors.length}</div>
                </div>
              </div>

              {/* Search & Filter Toolbar (Shared for Stock & Catalogue) */}
              {inventorySubTab !== 'vendors' && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 sm:max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#66615A]" />
                    <input
                      value={inventoryQuery}
                      onChange={(e) => setInventoryQuery(e.target.value)}
                      placeholder="Filter by SKU, garment name, or category..."
                      className="w-full min-h-[38px] rounded-md border border-[#E8E3DA] bg-[#F7F5F0] pl-9 pr-3 py-1.5 text-xs text-[#20201E] placeholder:text-[#66615A]/70 focus:border-[#D6C19A]"
                    />
                  </div>
                  <div className="inline-flex rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-1 text-xs">
                    {(
                      [
                        { id: 'all', label: 'All SKUs' },
                        { id: 'low', label: `Low Stock (${lowStockProducts.length})` },
                        { id: 'draft', label: 'Drafts / Inactive' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setInventoryFilter(f.id)}
                        className={`rounded px-3 py-1 font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          inventoryFilter === f.id
                            ? 'bg-[#17243A] text-[#F7F5F0] font-semibold'
                            : 'text-[#66615A] hover:text-[#17243A]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {inventorySubTab === 'stock' && (
                <div className="space-y-3">
                  {filteredProducts.length === 0 ? (
                    <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-6 text-center text-xs text-[#66615A]">
                      No matching SKUs under this filter.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredProducts.map((p) => {
                        const qty = Number(p.stock_qty);
                        const isLow = qty <= 10;
                        return (
                          <div
                            key={String(p.id)}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E8E3DA] bg-[#F7F5F0] px-4 py-3 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-mono-tabular text-[#B88940] mr-2">{String(p.sku)}</span>
                              <span className="font-medium text-[#20201E]">{String(p.name)}</span>
                              <span className="ml-2 text-[#66615A] hidden sm:inline">· {String(p.category)}</span>
                            </div>
                            <div className="flex items-center gap-2.5 font-mono-tabular">
                              <span className={isLow ? 'text-[#C75B55] font-semibold' : 'text-[#66615A]'}>
                                {qty} units {isLow ? '(Low)' : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleStockUpdate(String(p.id), qty + 10, String(p.status))}
                                className="rounded border border-[#E8E3DA] px-2.5 py-1 hover:border-[#D6C19A] text-[#20201E] cursor-pointer whitespace-nowrap"
                              >
                                +10 Restock
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleStockUpdate(
                                    String(p.id),
                                    qty,
                                    p.status === 'active' ? 'draft' : 'active'
                                  )
                                }
                                className="rounded border border-[#E8E3DA] px-2.5 py-1 uppercase text-[#66615A] hover:border-[#D6C19A] hover:text-[#17243A] cursor-pointer"
                              >
                                {String(p.status)}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {inventorySubTab === 'catalogue' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[#20201E]">
                      Storefront Catalogue &amp; Price Ledger ({filteredProducts.length} shown)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowNewProductForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded bg-[#17243A] px-3.5 py-2 text-xs font-semibold text-[#F7F5F0] hover:bg-[#17243A] cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {showNewProductForm ? 'Close Form' : 'Add New Garment'}
                    </button>
                  </div>

                  {catalogueNotice && <p className="text-xs text-[#B88940]">{catalogueNotice}</p>}

                  {showNewProductForm && (
                    <form
                      onSubmit={handleCreateProduct}
                      className="rounded-md border border-[#D6C19A]/35 bg-[#F7F5F0] p-4 space-y-3 text-xs"
                    >
                      <div className="font-semibold text-[#B88940]">Create New Storefront SKU</div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          required
                          value={npSku}
                          onChange={(e) => setNpSku(e.target.value.toUpperCase())}
                          placeholder="SKU (e.g. SK-M-SHT-020)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular"
                        />
                        <input
                          required
                          value={npName}
                          onChange={(e) => setNpName(e.target.value)}
                          placeholder="English Product Title"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                        />
                        <input
                          required
                          value={npNameBn}
                          onChange={(e) => setNpNameBn(e.target.value)}
                          placeholder="বাংলা নাম"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <select
                          value={npCategory}
                          onChange={(e) => setNpCategory(e.target.value)}
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                        >
                          <option value="Shirts">Shirts</option>
                          <option value="Men's T-shirts">Men&apos;s T-shirts</option>
                          <option value="Polo shirts">Polo shirts</option>
                          <option value="Trousers">Trousers</option>
                          <option value="Chinos">Chinos</option>
                          <option value="Jackets">Jackets</option>
                          <option value="Traditional wear">Traditional wear</option>
                          <option value="Shoes and lifestyle products">Shoes and lifestyle products</option>
                        </select>
                        <input
                          required
                          type="number"
                          min={100}
                          value={npPrice}
                          onChange={(e) => setNpPrice(e.target.value)}
                          placeholder="Price (BDT)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular"
                        />
                        <input
                          type="number"
                          min={100}
                          value={npCompareAt}
                          onChange={(e) => setNpCompareAt(e.target.value)}
                          placeholder="Compare At (optional)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular"
                        />
                        <input
                          required
                          type="number"
                          min={0}
                          value={npStock}
                          onChange={(e) => setNpStock(e.target.value)}
                          placeholder="Stock Qty"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          required
                          value={npFabric}
                          onChange={(e) => setNpFabric(e.target.value)}
                          placeholder="Fabric Composition & GSM"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                        />
                        <select
                          value={npMediaKey}
                          onChange={(e) => setNpMediaKey(e.target.value)}
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                        >
                          <option value="shirts_tailoring">Visual: Tailored Shirts &amp; Chinos</option>
                          <option value="tshirts_polos">Visual: Supima &amp; Polos</option>
                          <option value="hero_editorial">Visual: Wool &amp; Trousers</option>
                          <option value="outerwear_knitwear">Visual: Knitwear &amp; Jackets</option>
                          <option value="traditional_menswear">Visual: Jamdani &amp; Panjabi</option>
                          <option value="footwear_accessories">Visual: Leather &amp; Footwear</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <input
                          value={npDesc}
                          onChange={(e) => setNpDesc(e.target.value)}
                          placeholder="Garment tailoring & export origin description..."
                          className="flex-1 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                        />
                        <button
                          type="submit"
                          className="rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] cursor-pointer"
                        >
                          Save Product
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="overflow-x-auto rounded-md border border-[#E8E3DA] bg-[#F7F5F0]">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E8E3DA] text-[#66615A]">
                          <th className="py-2.5 px-3">SKU</th>
                          <th className="py-2.5 px-3">Product</th>
                          <th className="py-2.5 px-3">Dept / Category</th>
                          <th className="py-2.5 px-3">Price / Stock</th>
                          <th className="py-2.5 px-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono-tabular divide-y divide-white/6">
                        {filteredProducts.map((p) => {
                          const isEditing = editingProdId === String(p.id);
                          return (
                            <tr key={String(p.id)}>
                              <td className="py-2.5 px-3 text-[#B88940] whitespace-nowrap">{String(p.sku)}</td>
                              <td className="py-2.5 px-3 font-sans">{String(p.name)}</td>
                              <td className="py-2.5 px-3 font-sans text-[#66615A]">
                                {String(p.department)} · {String(p.category)}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {isEditing ? (
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="number"
                                      value={editProdPrice}
                                      onChange={(e) => setEditProdPrice(e.target.value)}
                                      className="w-20 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2 py-1 text-xs"
                                      aria-label="Edit Price BDT"
                                    />
                                    <input
                                      type="number"
                                      value={editProdStock}
                                      onChange={(e) => setEditProdStock(e.target.value)}
                                      className="w-16 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2 py-1 text-xs"
                                      aria-label="Edit Stock Qty"
                                    />
                                  </div>
                                ) : (
                                  <span>
                                    BDT {Number(p.price_bdt).toLocaleString()} · {Number(p.stock_qty)}u
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex flex-wrap gap-1.5">
                                  {isEditing ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleSaveProductEdit(String(p.id))}
                                        className="rounded bg-[#17243A] px-2.5 py-1 font-sans font-semibold text-[#F7F5F0] cursor-pointer"
                                      >
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingProdId(null)}
                                        className="rounded border border-[#E8E3DA] px-2.5 py-1 font-sans cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingProdId(String(p.id));
                                        setEditProdPrice(String(p.price_bdt));
                                        setEditProdStock(String(p.stock_qty));
                                      }}
                                      className="rounded border border-[#E8E3DA] px-2.5 py-1 font-sans hover:border-[#D6C19A] cursor-pointer whitespace-nowrap"
                                    >
                                      Edit Price
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleStockUpdate(
                                        String(p.id),
                                        Number(p.stock_qty),
                                        p.status === 'active' ? 'draft' : 'active'
                                      )
                                    }
                                    className="rounded border border-[#E8E3DA] px-2.5 py-1 uppercase hover:border-[#D6C19A] cursor-pointer"
                                  >
                                    {String(p.status)}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {inventorySubTab === 'vendors' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-[#20201E]">
                    Vendor Partner Onboarding ({vendors.length})
                  </h3>
                  {vendors.map((v) => (
                    <div
                      key={String(v.id)}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-sm">{String(v.business_name)}</div>
                        <div className="text-[#66615A] font-mono-tabular">
                          License: {String(v.trade_license)} · {String(v.district)}
                        </div>
                        <div className="mt-1 text-[#66615A]">
                          Selling: {v.selling_active === 1 ? 'Active' : 'Disabled'} · Settlement:{' '}
                          {v.settlement_active === 1 ? 'Active' : 'Disabled'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="uppercase font-mono-tabular text-[#B88940] mr-2">{String(v.status)}</span>
                        <button
                          type="button"
                          onClick={() => handleVendorDecision(String(v.id), 'approved')}
                          className="rounded border border-[#32856A]/40 px-3 py-1.5 text-[#32856A] hover:bg-[#32856A]/10 cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVendorDecision(String(v.id), 'suspended')}
                          className="rounded border border-[#C75B55]/50 px-3 py-1.5 text-[#C75B55] hover:bg-[#C75B55]/10 cursor-pointer"
                        >
                          Suspend
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 3: CAMPAIGNS                                          */}
          {/* ========================================================= */}
          {activeTab === 'campaigns' && (
            <div className="space-y-6 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E3DA] pb-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#20201E]">Campaigns &amp; Growth Studio</h2>
                  <p className="text-xs text-[#66615A]">
                    Real-time Meta/WhatsApp engagement, ad creatives &amp; AI bilingual copy.{' '}
                    <button
                      type="button"
                      onClick={() => setActiveTab('astra_studio')}
                      className="font-medium text-[#B88940] hover:underline cursor-pointer"
                    >
                      Open ASTRA Ad &amp; Content Agents →
                    </button>
                  </p>
                </div>
                <div className="inline-flex flex-wrap gap-1 rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-1">
                  {(
                    [
                      { id: 'social', label: 'Social & WhatsApp Hub' },
                      { id: 'studio', label: `Content & Ad Studio (${contentDrafts.length})` },
                      { id: 'cms', label: `Storefront CMS (${heroSlides.length} slides)` },
                      { id: 'promos', label: `Coupons & Affiliates (${coupons.length})` },
                    ] as Array<{ id: CampaignsSubTab; label: string }>
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setCampaignsSubTab(sub.id)}
                      className={`min-h-[36px] rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        campaignsSubTab === sub.id
                          ? 'bg-[#17243A] text-[#F7F5F0] font-semibold'
                          : 'text-[#66615A] hover:text-[#17243A]'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>

              {campaignsSubTab === 'social' && (
                <div className="space-y-6">
                  {/* Real-Time Engagement Metrics & Status */}
                  <div className="rounded-lg border border-[#E8E3DA] bg-[#F7F5F0] p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E3DA] pb-3">
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold text-[#20201E]">
                          <Activity className="h-4 w-4 text-[#B88940]" />
                          Real-Time Meta, Instagram &amp; WhatsApp Engagement &amp; Status
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#66615A] font-mono-tabular">
                          {engagement
                            ? `Last synced ${new Date(engagement.checkedAt).toLocaleTimeString()} · ${engagement.summary.liveConnectedPlatforms}/${engagement.summary.totalPlatforms} Live Graph APIs connected`
                            : 'Loading real-time channel telemetry...'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setLiveSyncEnabled((v) => !v)}
                          className={`rounded border px-2.5 py-1.5 text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                            liveSyncEnabled
                              ? 'border-[#D6C19A]/60 bg-[#D6C19A]/10 text-[#B88940]'
                              : 'border-[#E8E3DA] text-[#66615A]'
                          }`}
                        >
                          {liveSyncEnabled ? 'Auto-Refresh: 15s ON' : 'Auto-Refresh: PAUSED'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void loadEngagement()}
                          disabled={loadingEngagement}
                          className="inline-flex items-center gap-1.5 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5 text-[11px] font-medium text-[#20201E] hover:border-[#D6C19A] disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className={`h-3 w-3 ${loadingEngagement ? 'animate-spin' : ''}`} />
                          Sync Now
                        </button>
                      </div>
                    </div>

                    {engagement && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {engagement.platforms.map((pm) => {
                          const PlatformIcon =
                            pm.platform === 'facebook'
                              ? Globe
                              : pm.platform === 'instagram'
                                ? Camera
                                : MessageCircle;
                          const statusLabel =
                            pm.connectionStatus === 'live_connected'
                              ? 'LIVE GRAPH API'
                              : pm.connectionStatus === 'graph_error'
                                ? 'GRAPH TOKEN ERROR'
                                : 'WEBHOOK READY · AWAITING TOKEN';
                          const statusColor =
                            pm.connectionStatus === 'live_connected'
                              ? 'text-[#32856A] border-[#32856A]/40'
                              : pm.connectionStatus === 'graph_error'
                                ? 'text-[#C75B55] border-[#C75B55]/50'
                                : 'text-[#B88940] border-[#D6C19A]/40';

                          return (
                            <div
                              key={pm.platform}
                              className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4 space-y-3 flex flex-col justify-between"
                            >
                              <div className="space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <PlatformIcon className="h-4 w-4 shrink-0 text-[#B88940]" />
                                    <span className="font-semibold text-sm text-[#20201E] truncate">{pm.label}</span>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono-tabular">
                                  <span className={`rounded border px-2 py-0.5 uppercase ${statusColor}`}>
                                    {statusLabel}
                                  </span>
                                  <span className="text-[#66615A]">
                                    Auto-Reply: {pm.autoReplyEnabled ? 'ON' : 'OFF'}
                                  </span>
                                </div>

                                <div className="text-[11px] text-[#66615A] font-mono-tabular truncate">
                                  ID: <span className="text-[#20201E]">{pm.handleOrId}</span>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-2 border-y border-[#E8E3DA] py-2.5 font-mono-tabular">
                                <div>
                                  <div className="text-[10px] font-sans text-[#66615A]">Inbound Events</div>
                                  <div className="text-base font-semibold text-[#20201E]">
                                    {pm.internalMetrics.inboundCount}
                                    <span className="ml-1 text-[10px] font-normal text-[#66615A]">
                                      ({pm.internalMetrics.last24hMessages} /24h)
                                    </span>
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[10px] font-sans text-[#66615A]">Outbound Live / Q</div>
                                  <div className="text-base font-semibold text-[#B88940]">
                                    {pm.internalMetrics.outboundLiveCount} / {pm.internalMetrics.outboundQueuedCount}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[10px] font-sans text-[#66615A]">Published / Drafts</div>
                                  <div className="text-sm font-semibold text-[#20201E]">
                                    {pm.internalMetrics.publishedCount} /{' '}
                                    {pm.internalMetrics.draftsCount + pm.internalMetrics.queuedPostsCount}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[10px] font-sans text-[#66615A]">
                                    {pm.platform === 'whatsapp' ? 'WA Quality' : 'Followers'}
                                  </div>
                                  <div className="text-sm font-semibold text-[#20201E]">
                                    {pm.graphConnected && pm.externalMetrics
                                      ? pm.platform === 'whatsapp'
                                        ? String(pm.externalMetrics.qualityRating ?? 'VERIFIED')
                                        : Number(pm.externalMetrics.followersCount ?? 0).toLocaleString()
                                      : 'Pending Token'}
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-1 text-[10px] text-[#66615A] font-mono-tabular">
                                {pm.externalError && <div className="text-[#C75B55] font-sans">{pm.externalError}</div>}
                                {pm.graphConnected && pm.platform === 'instagram' && pm.externalMetrics?.mediaCount != null && (
                                  <div className="text-[#20201E]">Media Count: {String(pm.externalMetrics.mediaCount)}</div>
                                )}
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate">{pm.webhookPath}</span>
                                  <span className="shrink-0">
                                    {pm.lastActivityAt ? new Date(pm.lastActivityAt).toLocaleTimeString() : 'No events'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Channel Customization Cards */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-[#20201E]">Channel Configuration &amp; Custom Personas</h3>
                    {channels.map((ch) => {
                      const isEditing = editingChannelId === String(ch.id);
                      return (
                        <div key={String(ch.id)} className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-semibold text-sm text-[#20201E]">{String(ch.display_name)}</span>
                              <span className="ml-2 font-mono-tabular text-[#B88940] uppercase">
                                {String(ch.platform)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono-tabular uppercase text-[#66615A]">{String(ch.status)}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingChannelId(null);
                                  } else {
                                    setEditingChannelId(String(ch.id));
                                    setEditHandle(String(ch.handle_or_id || ''));
                                    setEditPageUrl(String(ch.page_url || ''));
                                    setEditTone(String(ch.brand_tone || ''));
                                    setEditAutoReply(String(ch.auto_reply_template || ''));
                                    setEditStatus(String(ch.status || 'active'));
                                  }
                                }}
                                className="rounded border border-[#E8E3DA] px-2.5 py-1 hover:border-[#D6C19A] cursor-pointer"
                              >
                                {isEditing ? 'Close' : 'Customize'}
                              </button>
                              {!['ch_facebook', 'ch_instagram', 'ch_whatsapp'].includes(String(ch.id)) && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteChannel(String(ch.id))}
                                  className="rounded border border-[#C75B55]/40 px-2 py-1 text-[11px] text-[#C75B55] hover:bg-[#C75B55]/15 cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </div>

                          {!isEditing ? (
                            <div className="text-[#66615A] space-y-1">
                              <div>
                                Handle / ID: <span className="font-mono-tabular text-[#20201E]">{String(ch.handle_or_id)}</span> ·
                                Link: <span className="font-mono-tabular text-[#B88940]">{String(ch.page_url || '—')}</span>
                              </div>
                              <div>Tone: {String(ch.brand_tone)}</div>
                            </div>
                          ) : (
                            <div className="pt-2 space-y-2 border-t border-[#E8E3DA]">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <input
                                  value={editHandle}
                                  onChange={(e) => setEditHandle(e.target.value)}
                                  placeholder="Page ID / Handle / Phone ID"
                                  className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5"
                                />
                                <input
                                  value={editPageUrl}
                                  onChange={(e) => setEditPageUrl(e.target.value)}
                                  placeholder="Channel URL (https://...)"
                                  className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5"
                                />
                                <select
                                  value={editStatus}
                                  onChange={(e) => setEditStatus(e.target.value)}
                                  className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5"
                                >
                                  <option value="active">active (show publicly)</option>
                                  <option value="configured">configured (show publicly)</option>
                                  <option value="awaiting_credentials">awaiting_credentials</option>
                                  <option value="paused">paused (hidden)</option>
                                </select>
                              </div>
                              <input
                                value={editTone}
                                onChange={(e) => setEditTone(e.target.value)}
                                placeholder="Brand Voice & Tone"
                                className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5"
                              />
                              <textarea
                                rows={2}
                                value={editAutoReply}
                                onChange={(e) => setEditAutoReply(e.target.value)}
                                placeholder="Auto-Reply Greeting Template"
                                className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveChannelEdit(String(ch.id))}
                                className="rounded bg-[#17243A] px-3 py-1.5 font-semibold text-[#F7F5F0] cursor-pointer"
                              >
                                Save Customization
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {channelMsg && <p className="text-[#B88940]">{channelMsg}</p>}
                  </div>

                  {/* Add Custom Social Media Channel */}
                  <form onSubmit={handleAddCustomChannel} className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-3">
                    <div className="flex items-center gap-1.5 font-semibold text-[#20201E]">
                      <Plus className="h-4 w-4 text-[#B88940]" /> Add Custom Social Media Channel (TikTok, YouTube, Messenger, etc.)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        required
                        value={newPlatform}
                        onChange={(e) => setNewPlatform(e.target.value)}
                        placeholder="Platform (e.g. tiktok)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                      />
                      <input
                        required
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        placeholder="Channel Title"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                      />
                      <input
                        required
                        value={newHandle}
                        onChange={(e) => setNewHandle(e.target.value)}
                        placeholder="@handle or ID"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                      />
                      <input
                        value={newPageUrl}
                        onChange={(e) => setNewPageUrl(e.target.value)}
                        placeholder="Channel URL (https://...)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={newTone}
                        onChange={(e) => setNewTone(e.target.value)}
                        placeholder="Custom tone & style instructions"
                        className="flex-1 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                      />
                      <button type="submit" className="rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] cursor-pointer">
                        Add Channel
                      </button>
                    </div>
                  </form>

                  {/* Voice Call & WhatsApp Outbound Agent Dispatch */}
                  <form onSubmit={handleCommDispatch} className="rounded-md border border-[#D6C19A]/35 bg-[#F7F5F0] p-4 space-y-3">
                    <div className="font-semibold text-[#B88940]">Voice Call Agent &amp; WhatsApp Messaging Dispatch</div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setCommChannel('whatsapp')}
                        className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 border cursor-pointer ${
                          commChannel === 'whatsapp' ? 'border-[#D6C19A] text-[#B88940]' : 'border-[#E8E3DA] text-[#66615A]'
                        }`}
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp Message
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommChannel('voice_call')}
                        className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 border cursor-pointer ${
                          commChannel === 'voice_call' ? 'border-[#D6C19A] text-[#B88940]' : 'border-[#E8E3DA] text-[#66615A]'
                        }`}
                      >
                        <Phone className="h-3.5 w-3.5" /> Outbound AI Voice Call
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        required
                        value={commPhone}
                        onChange={(e) => setCommPhone(e.target.value)}
                        placeholder="Customer Phone (+88017...)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                      />
                      <input
                        value={commName}
                        onChange={(e) => setCommName(e.target.value)}
                        placeholder="Customer Name (optional)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        required
                        value={commScript}
                        onChange={(e) => setCommScript(e.target.value)}
                        placeholder={
                          commChannel === 'whatsapp'
                            ? 'WhatsApp message in EN or বাংলা...'
                            : 'Spoken Bengali/English call script...'
                        }
                        className="flex-1 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                      />
                      <button type="submit" className="rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] cursor-pointer">
                        Dispatch
                      </button>
                    </div>
                    {commNotice && <p className="text-[#B88940]">{commNotice}</p>}
                  </form>

                  {communicationLogs.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold">
                        Recent Call &amp; WhatsApp Queue/Logs ({communicationLogs.length})
                      </h3>
                      {communicationLogs.slice(0, 8).map((cl) => (
                        <div
                          key={String(cl.id)}
                          className="rounded border border-[#E8E3DA] bg-[#F7F5F0] p-3 flex flex-wrap justify-between gap-2 font-mono-tabular"
                        >
                          <div>
                            <span className="text-[#B88940] uppercase">{String(cl.channel)}</span>
                            <span className="ml-2 text-[#20201E]">{String(cl.recipient_or_sender)}</span>
                            <div className="font-sans text-[#66615A] mt-0.5">{String(cl.message_or_script)}</div>
                          </div>
                          <span className="uppercase text-[#66615A]">{String(cl.provider_status)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {campaignsSubTab === 'studio' && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-[#20201E]">
                      Content Upload, Ad Studio &amp; AI Copy Agent
                    </h3>
                    <p className="mt-0.5 text-xs text-[#66615A]">
                      Upload campaign creatives directly to the Storefront Export Showcase &amp; Ad Feed, or generate bilingual EN/বাংলা marketing copy with AI.
                    </p>
                  </div>

                  {/* Direct Ad Creative & Content Uploader */}
                  <form
                    onSubmit={handleUploadContent}
                    className="rounded-md border border-[#D6C19A]/35 bg-[#F7F5F0] p-4 space-y-3 text-xs"
                  >
                    <div className="font-semibold text-[#B88940]">
                      Upload Content / Ad Creative to Storefront &amp; Social
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        value={uploadChannel}
                        onChange={(e) => setUploadChannel(e.target.value)}
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      >
                        <option value="storefront_ad">Storefront Feature Ad</option>
                        <option value="facebook">Facebook Page / Ad</option>
                        <option value="instagram">Instagram Post / Reel</option>
                        <option value="whatsapp">WhatsApp Broadcast</option>
                      </select>
                      <select
                        value={uploadProductId}
                        onChange={(e) => setUploadProductId(e.target.value)}
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      >
                        <option value="">Link Export Product (Optional)</option>
                        {products.slice(0, 14).map((p) => (
                          <option key={String(p.id)} value={String(p.id)}>
                            {String(p.sku)} — {String(p.name)}
                          </option>
                        ))}
                      </select>
                      <select
                        value={uploadMediaKey}
                        onChange={(e) => setUploadMediaKey(e.target.value)}
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      >
                        <option value="tshirts_polos">Preset: Supima &amp; Polos</option>
                        <option value="shirts_tailoring">Preset: Tailored Shirts &amp; Chinos</option>
                        <option value="hero_editorial">Preset: Charcoal Wool Editorial</option>
                        <option value="jackets_knitwear">Preset: Merino &amp; Outerwear</option>
                        <option value="panjabi_heritage">Preset: Heritage Panjabi</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        value={uploadTitle}
                        onChange={(e) => setUploadTitle(e.target.value)}
                        placeholder="Campaign / Ad Headline (e.g. EU Winter Export Lot Release)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                      <input
                        value={uploadBrief}
                        onChange={(e) => setUploadBrief(e.target.value)}
                        placeholder="Buyer Lot / Offer Note (e.g. Post-Shipment 25 Units Left)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                    </div>

                    <textarea
                      required
                      rows={2}
                      value={uploadCaption}
                      onChange={(e) => setUploadCaption(e.target.value)}
                      placeholder="Write bilingual or Bengali/English export-surplus story or ad caption..."
                      className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                      <input
                        value={uploadCta}
                        onChange={(e) => setUploadCta(e.target.value)}
                        placeholder="CTA Label"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                      <input
                        value={uploadHashtags}
                        onChange={(e) => setUploadHashtags(e.target.value)}
                        placeholder="Hashtags"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                      <label className="flex items-center justify-center gap-2 rounded border border-dashed border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#66615A] hover:border-[#D6C19A] cursor-pointer">
                        <span>{uploadMediaDataUrl ? 'Custom Image Ready ✓' : 'Upload Ad Image (Optional)'}</span>
                        <input type="file" accept="image/*" onChange={handleCreativeFileSelect} className="sr-only" />
                      </label>
                    </div>

                    {uploadMediaDataUrl && (
                      <div className="flex items-center gap-3">
                        <img
                          src={uploadMediaDataUrl}
                          alt="Ad preview"
                          className="h-14 w-20 rounded object-cover border border-[#E8E3DA]"
                        />
                        <button
                          type="button"
                          onClick={() => setUploadMediaDataUrl('')}
                          className="text-[11px] text-[#C75B55] hover:underline cursor-pointer"
                        >
                          Remove uploaded image
                        </button>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={uploadingContent}
                      className="inline-flex items-center gap-1.5 rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] hover:bg-[#17243A] disabled:opacity-50 cursor-pointer"
                    >
                      {uploadingContent ? 'Publishing...' : 'Upload & Publish to Storefront Showcase'}
                    </button>
                  </form>

                  <form
                    onSubmit={handleGenerateContent}
                    className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-3 text-xs"
                  >
                    <div className="font-semibold text-[#20201E]">AI Copy Generator (Content Studio Agent)</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        value={contentChannel}
                        onChange={(e) => setContentChannel(e.target.value)}
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      >
                        <option value="facebook">Facebook Page / Shop</option>
                        <option value="instagram">Instagram Post / Reel</option>
                        <option value="whatsapp">WhatsApp Promo Broadcast</option>
                        <option value="catalogue">Product Catalogue Copy</option>
                        <option value="voice_script">Voice Call Script</option>
                      </select>
                      <select
                        value={contentLang}
                        onChange={(e) => setContentLang(e.target.value as 'bilingual' | 'bn' | 'en')}
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      >
                        <option value="bilingual">Bilingual (বাংলা + EN)</option>
                        <option value="bn">Bengali (বাংলা)</option>
                        <option value="en">English Editorial</option>
                      </select>
                      <select
                        value={contentProductId}
                        onChange={(e) => setContentProductId(e.target.value)}
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      >
                        <option value="">All Collection / General</option>
                        {products.slice(0, 14).map((p) => (
                          <option key={String(p.id)} value={String(p.id)}>
                            {String(p.sku)} — {String(p.name)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        required
                        value={contentTopic}
                        onChange={(e) => setContentTopic(e.target.value)}
                        placeholder='Brief (e.g. "Friday evening black Jamdani Panjabi spotlight for Dhaka buyers")'
                        className="flex-1 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                      <button
                        type="submit"
                        disabled={generatingContent}
                        className="inline-flex items-center justify-center gap-1.5 rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] hover:bg-[#17243A] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {generatingContent ? 'Generating...' : 'Generate Copy'}
                      </button>
                    </div>
                    {contentNotice && <p className="text-[#B88940]">{contentNotice}</p>}
                  </form>

                  <div className="space-y-3">
                    <h4 className="text-sm font-semibold">Campaigns &amp; Content Drafts ({contentDrafts.length})</h4>
                    {contentDrafts.length === 0 ? (
                      <p className="text-xs text-[#66615A]">
                        No content drafts yet. Upload or generate a campaign above.
                      </p>
                    ) : (
                      contentDrafts.map((d) => (
                        <div key={String(d.id)} className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#B88940] uppercase">
                              {String(d.channel)} · {String(d.title)}
                            </span>
                            <span className="font-mono-tabular uppercase text-[#66615A]">{String(d.status)}</span>
                          </div>
                          <p className="whitespace-pre-wrap text-[#20201E] leading-relaxed">{String(d.caption)}</p>
                          <div className="text-[11px] text-[#66615A]">
                            <div>CTA: {String(d.cta || '')}</div>
                            <div className="text-[#B88940]">{String(d.hashtags || '')}</div>
                            {Boolean(d.visual_brief) && <div>Visual Brief: {String(d.visual_brief)}</div>}
                          </div>
                          {d.status === 'draft' && (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => handlePublishDraft(String(d.id), false)}
                                className="rounded border border-[#D6C19A]/50 px-3 py-1.5 text-xs font-medium text-[#B88940] hover:bg-[#D6C19A]/10 cursor-pointer"
                              >
                                Approve &amp; Publish / Queue to {String(d.channel)}
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePublishDraft(String(d.id), true)}
                                className="rounded border border-[#E8E3DA] px-3 py-1.5 text-xs font-medium text-[#20201E] hover:border-[#D6C19A] cursor-pointer"
                              >
                                Feature on Storefront Ad Feed
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {campaignsSubTab === 'cms' && (
                <div className="space-y-6">
                  {cmsNotice && (
                    <div className="rounded border border-[#D6C19A]/45 bg-[#D6C19A]/10 px-4 py-2.5 text-xs text-[#B88940]">
                      {cmsNotice}
                    </div>
                  )}

                  {/* 1. Promotional Announcement Bar Editor */}
                  <form
                    onSubmit={handleSaveAnnouncement}
                    className="rounded-md border border-[#D6C19A]/35 bg-[#F7F5F0] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#B88940]">
                        1. Top Promotional Announcement Bar
                      </span>
                      <label className="inline-flex items-center gap-2 text-xs text-[#20201E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={annActive}
                          onChange={(e) => setAnnActive(e.target.checked)}
                          className="accent-[#D8C6A5]"
                        />
                        Active on Storefront
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        value={annEn}
                        onChange={(e) => setAnnEn(e.target.value)}
                        placeholder="Announcement Text (EN)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                      <input
                        required
                        value={annBn}
                        onChange={(e) => setAnnBn(e.target.value)}
                        placeholder="ঘোষণা টেক্সট (বাংলা)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <input
                        value={annLink}
                        onChange={(e) => setAnnLink(e.target.value)}
                        placeholder="Target URL (e.g. /shop)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular text-[#20201E]"
                      />
                      <label className="flex items-center gap-2 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5 text-[11px] text-[#66615A]">
                        Bg
                        <input
                          type="color"
                          value={annBgColor}
                          onChange={(e) => setAnnBgColor(e.target.value)}
                          className="h-5 w-8 bg-transparent"
                        />
                      </label>
                      <label className="flex items-center gap-2 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5 text-[11px] text-[#66615A]">
                        Text
                        <input
                          type="color"
                          value={annTextColor}
                          onChange={(e) => setAnnTextColor(e.target.value)}
                          className="h-5 w-8 bg-transparent"
                        />
                      </label>
                      <label className="flex items-center gap-2 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5 text-[11px] text-[#66615A]">
                        Accent
                        <input
                          type="color"
                          value={annAccentColor}
                          onChange={(e) => setAnnAccentColor(e.target.value)}
                          className="h-5 w-8 bg-transparent"
                        />
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] hover:bg-[#17243A] cursor-pointer"
                    >
                      Save Announcement Bar
                    </button>
                  </form>

                  {/* 2. Editable Homepage Hero Campaign Carousel */}
                  <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-4">
                    <div className="font-semibold text-[#20201E]">
                      2. Homepage Hero Advertising Carousel ({heroSlides.length} slides)
                    </div>
                    <form onSubmit={handleCreateHeroSlide} className="space-y-3 border-b border-[#E8E3DA] pb-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select
                          value={heroSlideType}
                          onChange={(e) => setHeroSlideType(e.target.value as 'image' | 'video')}
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        >
                          <option value="image">Promo Photography Slide</option>
                          <option value="video">Fabric Video Slide</option>
                        </select>
                        <input
                          value={heroBadge}
                          onChange={(e) => setHeroBadge(e.target.value)}
                          placeholder="Discount Label (e.g. UP TO 30% OFF)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular text-[#20201E]"
                        />
                        <input
                          value={heroCtaUrl}
                          onChange={(e) => setHeroCtaUrl(e.target.value)}
                          placeholder="Destination Route (e.g. /category/panjabi)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular text-[#20201E]"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          required
                          value={heroTitleEn}
                          onChange={(e) => setHeroTitleEn(e.target.value)}
                          placeholder="Headline (EN) e.g. WINTER COLLECTION."
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        />
                        <input
                          required
                          value={heroTitleBn}
                          onChange={(e) => setHeroTitleBn(e.target.value)}
                          placeholder="শিরোনাম (বাংলা)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        />
                        <input
                          value={heroSubEn}
                          onChange={(e) => setHeroSubEn(e.target.value)}
                          placeholder="Subtitle (EN)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        />
                        <input
                          value={heroSubBn}
                          onChange={(e) => setHeroSubBn(e.target.value)}
                          placeholder="উপ-শিরোনাম (বাংলা)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        />
                        <input
                          value={heroCtaEn}
                          onChange={(e) => setHeroCtaEn(e.target.value)}
                          placeholder="Button Text (EN)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        />
                        <input
                          value={heroCtaBn}
                          onChange={(e) => setHeroCtaBn(e.target.value)}
                          placeholder="বাটন টেক্সট (বাংলা)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <select
                          value={heroMediaKey}
                          onChange={(e) => setHeroMediaKey(e.target.value)}
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                        >
                          <option value="hero_editorial">Preset: Menswear Editorial</option>
                          <option value="traditional_menswear">Preset: Jamdani Panjabi</option>
                          <option value="shirts_tailoring">Preset: Tailored Shirts</option>
                          <option value="tshirts_polos">Preset: Supima &amp; Polos</option>
                          <option value="outerwear_knitwear">Preset: Jackets &amp; Knitwear</option>
                          <option value="footwear_accessories">Preset: Leather Footwear</option>
                        </select>
                        <label className="flex items-center justify-center rounded border border-dashed border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#66615A] hover:border-[#D6C19A] cursor-pointer">
                          <span>{heroMediaDataUrl ? 'Custom Hero Banner Ready ✓' : 'Upload Custom Hero Image'}</span>
                          <input type="file" accept="image/*" onChange={handleHeroImageUpload} className="sr-only" />
                        </label>
                      </div>
                      <button
                        type="submit"
                        className="rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] hover:bg-[#17243A] cursor-pointer"
                      >
                        Add Hero Campaign Slide
                      </button>
                    </form>

                    <div className="space-y-2">
                      {heroSlides.map((sl) => (
                        <div
                          key={String(sl.id)}
                          className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-tabular text-[11px] text-[#B88940]">
                                [{String(sl.slide_type || 'image').toUpperCase()}] {String(sl.discount_badge || '')}
                              </span>
                              <span className="font-semibold text-[#20201E] truncate">{String(sl.title_en)}</span>
                            </div>
                            <div className="text-[11px] text-[#66615A]">
                              {String(sl.title_bn)} → <span className="font-mono-tabular">{String(sl.cta_url)}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleToggleHeroSlide(String(sl.id), Number(sl.active) !== 1)}
                              className={`rounded border px-2.5 py-1 text-[11px] cursor-pointer ${
                                Number(sl.active) === 1
                                  ? 'border-[#32856A]/40 text-[#32856A]'
                                  : 'border-[#E8E3DA] text-[#66615A]'
                              }`}
                            >
                              {Number(sl.active) === 1 ? 'Active' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteHeroSlide(String(sl.id))}
                              className="rounded border border-[#C75B55]/40 px-2.5 py-1 text-[11px] text-[#C75B55] hover:bg-[#C75B55]/15 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3. Corporate Contact Info, Map Coordinates & SEO Defaults */}
                  <form
                    onSubmit={handleSaveSeoSettings}
                    className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-3"
                  >
                    <div className="font-semibold text-[#20201E]">
                      3. Official Company Contact, Map Coordinates &amp; SEO Defaults
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        value={seoBrandName}
                        onChange={(e) => setSeoBrandName(e.target.value)}
                        placeholder="Brand Name"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                      <input
                        value={seoEmail}
                        onChange={(e) => setSeoEmail(e.target.value)}
                        placeholder="Official Email (info@swapsnokutheir.com)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                      <input
                        value={seoPhone}
                        onChange={(e) => setSeoPhone(e.target.value)}
                        placeholder="Helpline (+8809658182256)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        value={seoWhatsapp}
                        onChange={(e) => setSeoWhatsapp(e.target.value)}
                        placeholder="Office WhatsApp (+8801994717672)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                      <input
                        value={seoWebsite}
                        onChange={(e) => setSeoWebsite(e.target.value)}
                        placeholder="Official Website URL"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={seoLat}
                          onChange={(e) => setSeoLat(e.target.value)}
                          placeholder="Latitude (23.6070)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-2 font-mono-tabular text-[#20201E]"
                        />
                        <input
                          value={seoLng}
                          onChange={(e) => setSeoLng(e.target.value)}
                          placeholder="Longitude (89.8429)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-2 font-mono-tabular text-[#20201E]"
                        />
                      </div>
                    </div>
                    <input
                      value={seoOfficeAddress}
                      onChange={(e) => setSeoOfficeAddress(e.target.value)}
                      placeholder="Official Corporate Office Address"
                      className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                    />
                    <input
                      value={seoTitleEn}
                      onChange={(e) => setSeoTitleEn(e.target.value)}
                      placeholder="Homepage Meta Title"
                      className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                    />
                    <textarea
                      rows={2}
                      value={seoDescEn}
                      onChange={(e) => setSeoDescEn(e.target.value)}
                      placeholder="Homepage Meta Description"
                      className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[#20201E]"
                    />
                    <button
                      type="submit"
                      className="rounded border border-[#D6C19A]/50 bg-[#D6C19A]/15 px-4 py-2 font-semibold text-[#B88940] hover:bg-[#17243A] hover:text-[#F7F5F0] cursor-pointer"
                    >
                      Save Company Contact, Map &amp; SEO Settings
                    </button>
                  </form>

                  {/* 4. Corporate Leadership Digital Business Cards Editor */}
                  <div className="rounded-md border border-[#D6C19A]/35 bg-[#F7F5F0] p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[#B88940]">
                          4. Leadership Digital Business Cards (/chairman &amp; /managing-director)
                        </div>
                        <p className="text-[11px] text-[#66615A]">
                          Update official Chairman &amp; Managing Director digital cards or upload real executive portraits (never AI-generated).
                        </p>
                      </div>
                      {leadershipNotice && <span className="text-[#B88940]">{leadershipNotice}</span>}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {(['chairman', 'managing-director'] as const).map((slug) => {
                        const d = leadershipDrafts[slug];
                        if (!d) return null;
                        const updateField = (key: keyof LeadershipProfile, val: string | null) => {
                          setLeadershipDrafts((prev) => ({
                            ...prev,
                            [slug]: { ...prev[slug], [key]: val },
                          }));
                        };
                        return (
                          <div key={slug} className="rounded border border-[#E8E3DA] bg-[#FFFFFF] p-4 space-y-3 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#20201E] uppercase tracking-wider">
                                /{slug} — {d.designation}
                              </span>
                              <a
                                href={`/${slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] text-[#B88940] hover:underline"
                              >
                                Preview Live Card ↗
                              </a>
                            </div>

                            <div className="flex items-center gap-3">
                              {d.photo_data_url ? (
                                <img
                                  src={d.photo_data_url}
                                  alt={d.name}
                                  className="h-14 w-14 rounded-lg object-cover border border-[#D6C19A]/45"
                                />
                              ) : (
                                <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-[#E8E3DA] bg-[#F7F5F0] text-[#B88940] font-semibold">
                                  {d.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="flex flex-wrap gap-2">
                                <label className="inline-flex items-center gap-1.5 rounded border border-[#D6C19A]/45 bg-[#F7F5F0] px-2.5 py-1.5 text-[11px] text-[#B88940] cursor-pointer">
                                  <Camera className="h-3.5 w-3.5" />
                                  Upload Portrait
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={(e) => handleLeadershipPhotoUpload(slug, e)}
                                    className="sr-only"
                                  />
                                </label>
                                {d.photo_data_url && (
                                  <button
                                    type="button"
                                    onClick={() => updateField('photo_data_url', null)}
                                    className="rounded border border-[#C75B55]/40 px-2.5 py-1.5 text-[11px] text-[#C75B55] cursor-pointer"
                                  >
                                    Remove Photo
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <input
                                value={d.name}
                                onChange={(e) => updateField('name', e.target.value)}
                                placeholder="Full Name"
                                className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 text-[#20201E]"
                              />
                              <input
                                value={d.designation}
                                onChange={(e) => updateField('designation', e.target.value)}
                                placeholder="Designation"
                                className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 text-[#20201E]"
                              />
                              <input
                                value={d.direct_phone}
                                onChange={(e) => updateField('direct_phone', e.target.value)}
                                placeholder="Direct Phone"
                                className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular text-[#20201E]"
                              />
                              <input
                                value={d.whatsapp_number}
                                onChange={(e) => updateField('whatsapp_number', e.target.value)}
                                placeholder="WhatsApp Number"
                                className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular text-[#20201E]"
                              />
                            </div>
                            <input
                              value={d.email}
                              onChange={(e) => updateField('email', e.target.value)}
                              placeholder="Executive Email"
                              className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular text-[#20201E]"
                            />
                            <input
                              value={d.office_address}
                              onChange={(e) => updateField('office_address', e.target.value)}
                              placeholder="Office Address"
                              className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 text-[#20201E]"
                            />
                            <textarea
                              rows={2}
                              value={d.bio_en}
                              onChange={(e) => updateField('bio_en', e.target.value)}
                              placeholder="English Executive Bio"
                              className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 text-[#20201E]"
                            />
                            <textarea
                              rows={2}
                              value={d.bio_bn}
                              onChange={(e) => updateField('bio_bn', e.target.value)}
                              placeholder="বাংলা পরিচিতি"
                              className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 text-[#20201E]"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveLeadershipProfile(slug)}
                              className="w-full rounded bg-[#17243A] py-2 font-semibold text-[#F7F5F0] hover:bg-[#17243A] cursor-pointer"
                            >
                              Save {d.designation} Card
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {campaignsSubTab === 'promos' && (
                <div className="space-y-6">
                  {/* Promo Coupons & Seasonal Discount Engine */}
                  <div className="rounded-md border border-[#D6C19A]/35 bg-[#F7F5F0] p-4 space-y-3">
                    <div className="font-semibold text-[#B88940]">
                      Promo Coupons &amp; Export Drop Discounts ({coupons.length})
                    </div>
                    <form onSubmit={handleCreateCoupon} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                      <input
                        required
                        value={cpCode}
                        onChange={(e) => setCpCode(e.target.value.toUpperCase())}
                        placeholder="Code (EID15)"
                        className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-2 font-mono-tabular"
                      />
                      <input
                        required
                        value={cpDesc}
                        onChange={(e) => setCpDesc(e.target.value)}
                        placeholder="Description"
                        className="sm:col-span-2 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-2"
                      />
                      <div className="flex gap-1.5">
                        <select
                          value={cpType}
                          onChange={(e) => setCpType(e.target.value as 'percentage' | 'fixed_bdt')}
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2 py-2"
                        >
                          <option value="percentage">% Off</option>
                          <option value="fixed_bdt">BDT Off</option>
                        </select>
                        <input
                          required
                          type="number"
                          min={1}
                          value={cpValue}
                          onChange={(e) => setCpValue(e.target.value)}
                          placeholder="Val"
                          className="w-16 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2 py-2 font-mono-tabular"
                        />
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min={0}
                          value={cpMinOrder}
                          onChange={(e) => setCpMinOrder(e.target.value)}
                          placeholder="Min BDT"
                          className="w-20 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2 py-2 font-mono-tabular"
                        />
                        <button type="submit" className="flex-1 rounded bg-[#17243A] px-3 py-2 font-semibold text-[#F7F5F0] cursor-pointer">
                          Add
                        </button>
                      </div>
                    </form>
                    {couponNotice && <p className="text-[#B88940]">{couponNotice}</p>}
                    <div className="space-y-1.5">
                      {coupons.map((cp) => (
                        <div
                          key={String(cp.id)}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular"
                        >
                          <div>
                            <span className="font-semibold text-[#B88940]">{String(cp.code)}</span>
                            <span className="ml-2 font-sans text-[#66615A]">{String(cp.description)}</span>
                            <span className="ml-2 text-[#20201E]">
                              (
                              {cp.discount_type === 'percentage'
                                ? `${Number(cp.discount_value)}%`
                                : `BDT ${Number(cp.discount_value)}`}{' '}
                              · Min {Number(cp.min_order_bdt)} · Used {Number(cp.used_count)}/{Number(cp.max_uses)})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleToggleCoupon(String(cp.id), Number(cp.active) !== 1)}
                            className={`rounded border px-2.5 py-1 text-[11px] uppercase cursor-pointer ${
                              Number(cp.active) === 1
                                ? 'border-[#32856A]/40 text-[#32856A]'
                                : 'border-[#E8E3DA] text-[#66615A]'
                            }`}
                          >
                            {Number(cp.active) === 1 ? 'Active' : 'Paused'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* SMS Promotional Campaign & Offer Dispatcher */}
                  <div className="rounded-md border border-[#D6C19A]/35 bg-[#F7F5F0] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[#B88940]">
                          SMS Promotional Campaign &amp; Offer Dispatcher ({smsCampaigns.length})
                        </div>
                        <p className="text-[11px] text-[#66615A]">
                          Broadcast seasonal drop announcements or gift codes via configured SMS_GATEWAY_URL or Twilio SMS.
                        </p>
                      </div>
                    </div>
                    <form onSubmit={handleSendSmsCampaign} className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          required
                          value={smsTitle}
                          onChange={(e) => setSmsTitle(e.target.value)}
                          placeholder="Campaign Title (e.g. Eid Capsule Alert)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                        />
                        <select
                          value={smsAudience}
                          onChange={(e) =>
                            setSmsAudience(e.target.value as 'all_phones' | 'verified_phones' | 'repeat_buyers')
                          }
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                        >
                          <option value="all_phones">All Customer Phones</option>
                          <option value="verified_phones">OTP-Verified Phones Only</option>
                          <option value="repeat_buyers">Repeat Order Buyers</option>
                        </select>
                        <input
                          value={smsTestPhone}
                          onChange={(e) => setSmsTestPhone(e.target.value)}
                          placeholder="Test Single Phone (optional)"
                          className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular"
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          required
                          value={smsMessage}
                          onChange={(e) => setSmsMessage(e.target.value)}
                          placeholder="SMS copy (max 480 chars, e.g. Swapno Kutheir: Use EID15 for 15% OFF on Jamdani Panjabi...)"
                          className="flex-1 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                        />
                        <button
                          type="submit"
                          disabled={smsBusy}
                          className="rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] hover:bg-[#17243A] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          {smsBusy ? 'Dispatching...' : 'Send SMS Campaign'}
                        </button>
                      </div>
                    </form>
                    {smsNotice && <p className="text-[#B88940]">{smsNotice}</p>}
                    {smsCampaigns.length > 0 && (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {smsCampaigns.slice(0, 6).map((sc) => (
                          <div
                            key={String(sc.id)}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 text-[11px]"
                          >
                            <div>
                              <span className="font-semibold text-[#20201E]">{String(sc.title)}</span>
                              <span className="ml-2 font-mono-tabular text-[#66615A]">
                                ({String(sc.audience_filter)} · {Number(sc.total_recipients || 0)} recipients)
                              </span>
                            </div>
                            <span
                              className={`font-mono-tabular uppercase ${
                                sc.gateway_status === 'dispatched_live' ? 'text-[#32856A]' : 'text-[#B88940]'
                              }`}
                            >
                              {String(sc.gateway_status)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Loyalty Credit Grant & Gift Voucher Minting */}
                  <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-4">
                    <div className="font-semibold text-[#20201E]">
                      Loyalty Wallet Credit Grant &amp; Gift Vouchers ({giftVouchers.length})
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <form onSubmit={handleGrantLoyaltyCredit} className="space-y-2 rounded border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#B88940]">
                          Grant Store Credit to Customer
                        </div>
                        <input
                          required
                          value={grantIdentifier}
                          onChange={(e) => setGrantIdentifier(e.target.value)}
                          placeholder="Customer Email, User ID (usr_...), or Phone"
                          className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-2"
                        />
                        <div className="flex gap-2">
                          <input
                            required
                            type="number"
                            min={10}
                            max={100000}
                            value={grantAmount}
                            onChange={(e) => setGrantAmount(e.target.value)}
                            placeholder="Amount BDT"
                            className="w-28 rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-2 font-mono-tabular"
                          />
                          <input
                            value={grantNotes}
                            onChange={(e) => setGrantNotes(e.target.value)}
                            placeholder="Reason / Note"
                            className="flex-1 rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-2"
                          />
                          <button
                            type="submit"
                            disabled={grantBusy}
                            className="rounded bg-[#17243A] px-3 py-2 font-semibold text-[#F7F5F0] hover:bg-[#17243A] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            {grantBusy ? 'Granting...' : 'Grant Credit'}
                          </button>
                        </div>
                        {grantNotice && <p className="text-[11px] text-[#B88940]">{grantNotice}</p>}
                      </form>

                      <form onSubmit={handleCreateGiftVoucher} className="space-y-2 rounded border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#B88940]">
                          Mint Single-Use Gift Voucher (SKGIFT)
                        </div>
                        <input
                          value={gvCode}
                          onChange={(e) => setGvCode(e.target.value.toUpperCase())}
                          placeholder="Custom Code (optional, auto SKGIFT-...)"
                          className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-2 font-mono-tabular"
                        />
                        <div className="flex gap-2">
                          <input
                            required
                            type="number"
                            min={50}
                            max={100000}
                            value={gvAmount}
                            onChange={(e) => setGvAmount(e.target.value)}
                            placeholder="Worth BDT"
                            className="flex-1 rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-2 font-mono-tabular"
                          />
                          <input
                            type="number"
                            min={0}
                            value={gvMinOrder}
                            onChange={(e) => setGvMinOrder(e.target.value)}
                            placeholder="Min Order BDT"
                            className="flex-1 rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-2 font-mono-tabular"
                          />
                          <button
                            type="submit"
                            disabled={gvBusy}
                            className="rounded bg-[#17243A] px-3 py-2 font-semibold text-[#F7F5F0] hover:bg-[#17243A] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            {gvBusy ? 'Minting...' : 'Mint Voucher'}
                          </button>
                        </div>
                        {gvNotice && <p className="text-[11px] text-[#B88940]">{gvNotice}</p>}
                      </form>
                    </div>

                    {giftVouchers.length > 0 && (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {giftVouchers.slice(0, 8).map((v) => (
                          <div
                            key={String(v.id)}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5 text-[11px] font-mono-tabular"
                          >
                            <div>
                              <span className="font-semibold text-[#B88940]">{String(v.code)}</span>
                              <span className="ml-2 text-[#20201E]">BDT {Number(v.amount_bdt || 0).toLocaleString()}</span>
                              <span className="ml-2 text-[#66615A]">(Min {Number(v.min_order_bdt || 0)})</span>
                            </div>
                            <span
                              className={`uppercase ${
                                v.status === 'active' ? 'text-[#32856A]' : 'text-[#66615A]'
                              }`}
                            >
                              {String(v.status)}
                              {v.redeemed_order_number ? ` · ${String(v.redeemed_order_number)}` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Telegram Bot Dispatch */}
                  <form onSubmit={handleTelegramDispatch} className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-3">
                    <div className="font-semibold text-[#20201E]">Telegram Bot Alert &amp; Channel Dispatch</div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        value={tgChatId}
                        onChange={(e) => setTgChatId(e.target.value)}
                        placeholder="Chat ID (optional, defaults to TELEGRAM_CHAT_ID)"
                        className="sm:w-56 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2 font-mono-tabular"
                      />
                      <input
                        required
                        value={tgMessage}
                        onChange={(e) => setTgMessage(e.target.value)}
                        placeholder="Order drop / restock alert message for Telegram..."
                        className="flex-1 rounded border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-2"
                      />
                      <button type="submit" className="rounded bg-[#17243A] px-4 py-2 font-semibold text-[#F7F5F0] cursor-pointer">
                        Send Telegram
                      </button>
                    </div>
                    {tgNotice && <p className="text-[#B88940]">{tgNotice}</p>}
                    {telegramLogs.length > 0 && (
                      <div className="text-[11px] font-mono-tabular text-[#66615A]">
                        Recent Telegram events:{' '}
                        {telegramLogs
                          .slice(0, 3)
                          .map((l) => `${String(l.action)} (${String(l.created_at).slice(11, 19)})`)
                          .join(' · ')}
                      </div>
                    )}
                  </form>

                  {/* Complete-the-Look Bundles */}
                  <div className="border-t border-[#E8E3DA] pt-4 space-y-2">
                    <h3 className="text-sm font-semibold">Complete-the-Look Bundles ({looks.length})</h3>
                    {looks.map((l) => (
                      <div
                        key={String(l.id)}
                        className="flex items-center justify-between rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3"
                      >
                        <div>
                          <div className="font-semibold">{String(l.title)}</div>
                          <div className="text-[#66615A]">{String(l.subtitle)}</div>
                        </div>
                        <span className="font-mono-tabular text-[#B88940]">-{Number(l.bundle_discount_pct)}% Bundle</span>
                      </div>
                    ))}
                  </div>

                  {/* Affiliate & Partner Network */}
                  <div className="border-t border-[#E8E3DA] pt-4 space-y-4">
                    <h3 className="text-sm font-semibold">Affiliate &amp; Partner Network ({affiliates.length})</h3>
                    <div className="space-y-2">
                      {affiliates.map((a) => (
                        <div
                          key={String(a.id)}
                          className="flex flex-wrap justify-between gap-3 rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3 text-xs font-mono-tabular"
                        >
                          <div>
                            <span className="text-[#B88940] font-semibold">{String(a.code)}</span>
                            <span className="ml-2 font-sans text-[#66615A]">{String(a.partner_name)}</span>
                          </div>
                          <div>Sales: BDT {Number(a.total_sales_bdt).toLocaleString()}</div>
                          <div>Earned: BDT {Number(a.earned_commission_bdt).toLocaleString()}</div>
                          <span className="uppercase">{String(a.status)}</span>
                        </div>
                      ))}
                    </div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#66615A]">
                      Payout Requests ({payouts.length})
                    </h4>
                    {payouts.map((p) => (
                      <div
                        key={String(p.id)}
                        className="flex items-center justify-between rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3 text-xs font-mono-tabular"
                      >
                        <span>
                          {String(p.code)} · BDT {Number(p.amount_bdt).toLocaleString()} ({String(p.account_ref)})
                        </span>
                        <div className="flex gap-2">
                          <span className="uppercase text-[#B88940]">{String(p.status)}</span>
                          {p.status === 'requested' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handlePayoutDecision(String(p.id), 'paid')}
                                className="underline text-[#32856A] cursor-pointer"
                              >
                                Mark Paid
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePayoutDecision(String(p.id), 'rejected')}
                                className="underline text-[#C75B55] cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 4: INTEGRATION SETTINGS                               */}
          {/* ========================================================= */}
          {activeTab === 'integrations' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E3DA] pb-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#20201E]">Integration Settings &amp; Security</h2>
                  <p className="text-xs text-[#66615A]">
                    Astra Studio Pipeline bridge, registered external gateways, Google Sheets catalog sync, cloud jobs, and MFA audit logs.
                  </p>
                </div>
                <div className="inline-flex flex-wrap gap-1 rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-1">
                  {(
                    [
                      { id: 'pipeline', label: 'Pipeline & Connectors' },
                      { id: 'sheets', label: 'Google Workspace Suite' },
                      { id: 'security', label: `Security & Audit (${auditLogs.length})` },
                    ] as Array<{ id: IntegrationsSubTab; label: string }>
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setIntegrationsSubTab(sub.id)}
                      className={`min-h-[36px] rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        integrationsSubTab === sub.id
                          ? 'bg-[#17243A] text-[#F7F5F0] font-semibold'
                          : 'text-[#66615A] hover:text-[#17243A]'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>

              {integrationsSubTab === 'pipeline' && (
                <AstraPipelineIntegrationsBlock
                  integrations={integrations}
                  jobs={jobs}
                  bridgeManifest={bridgeManifest}
                  onRunJob={handleRunJob}
                />
              )}

              {integrationsSubTab === 'sheets' && (
                <div className="space-y-4">
                  <GoogleSheetsPickerPanel products={storefrontProducts} />
                </div>
              )}

              {integrationsSubTab === 'security' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-[#20201E]">
                    Security &amp; Audit Logs ({auditLogs.length})
                  </h3>
                  <div className="space-y-2 max-h-[480px] overflow-y-auto">
                    {auditLogs.map((log) => (
                      <div
                        key={String(log.id)}
                        className="flex flex-wrap justify-between gap-2 rounded border border-[#E8E3DA] bg-[#F7F5F0] px-3 py-2 text-[11px] font-mono-tabular"
                      >
                        <span className="text-[#B88940]">{String(log.action)}</span>
                        <span className="text-[#66615A]">
                          {String(log.actor_role || 'guest')} · {String(log.resource_type)}
                        </span>
                        <span className="text-[#66615A]">{String(log.created_at).slice(0, 19)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

const EMBED_SNIPPET = `<script src="${ASTRA_PIPELINE_WIDGET_URL}" data-project="${ASTRA_PIPELINE_PROJECT}" async></script>`;

function AstraPipelineIntegrationsBlock({
  integrations,
  jobs,
  bridgeManifest,
  onRunJob,
}: {
  integrations: Array<Record<string, unknown>>;
  jobs: Array<Record<string, unknown>>;
  bridgeManifest: Record<string, unknown> | null;
  onRunJob: (id: string) => Promise<void> | void;
}) {
  const [widgetTelemetry, setWidgetTelemetry] = useState<AstraWidgetTelemetry>(() => getAstraWidgetTelemetry());
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [handshakeResult, setHandshakeResult] = useState<Record<string, unknown> | null>(null);
  const [checkingHandshake, setCheckingHandshake] = useState(false);

  useEffect(() => {
    setWidgetTelemetry(getAstraWidgetTelemetry());
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<AstraWidgetTelemetry>;
      if (custom.detail) setWidgetTelemetry(custom.detail);
    };
    window.addEventListener('astra-widget-status-change', handler);
    return () => window.removeEventListener('astra-widget-status-change', handler);
  }, []);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(EMBED_SNIPPET);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 2000);
    } catch {
      // ignore clipboard error in restricted context
    }
  };

  const handleVerifyHandshake = async () => {
    setCheckingHandshake(true);
    try {
      const res = await fetch('/api/v1/storefront/pipeline-context');
      const data = (await res.json()) as Record<string, unknown>;
      setHandshakeResult({ httpStatus: res.status, ...data });
    } catch {
      setHandshakeResult({ error: 'Failed to reach /api/v1/storefront/pipeline-context' });
    } finally {
      setCheckingHandshake(false);
    }
  };

  const statusBadgeClass =
    widgetTelemetry.status === 'loaded'
      ? 'border-[#32856A]/35 bg-[#32856A]/10 text-[#32856A]'
      : widgetTelemetry.status === 'error'
        ? 'border-[#D6C19A]/40 bg-[#D6C19A]/10 text-[#B88940]'
        : 'border-[#E8E3DA] bg-[#F7F5F0] text-[#66615A]';

  const statusLabel =
    widgetTelemetry.status === 'loaded'
      ? 'Widget Script Executed'
      : widgetTelemetry.status === 'error'
        ? 'Session Cookie / Origin Required'
        : 'Loading Script...';

  return (
    <div className="space-y-5">
      <p className="text-xs text-[#66615A]">
        Connected to Astra Studio Pipeline (<code className="text-[#B88940]">{ASTRA_PIPELINE_PROJECT}</code>) and private server-to-server bridge endpoints secured via <code className="text-[#B88940]">X-ASTRA-BRIDGE-KEY</code>.
      </p>

      {/* Launch Diagnostic Test Page (/admin/pipeline-test) */}
      <div className="rounded-xl border border-[#D6C19A] bg-[#17243A] p-4 text-[#F7F5F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#D6C19A]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#D6C19A]">
              Live Bridge Diagnostic Suite
            </span>
            <span className="rounded bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 text-[10px] font-mono-tabular font-bold">
              /admin/pipeline-test
            </span>
          </div>
          <p className="text-xs text-[#B8AA96]">
            Dedicated test console measuring bridge latency, multi-cloud status (Google Cloud, Firebase, Vercel, Cloudflare), and real-time log of the last 5 dispatched pipeline events.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigateTo('/admin/pipeline-test')}
          className="inline-flex items-center gap-2 rounded-lg bg-[#D6C19A] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#17243A] hover:bg-[#E2D2B3] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Activity className="h-3.5 w-3.5" />
          Open Diagnostic Test Page
        </button>
      </div>

      {/* Active Astra Studio Pipeline Widget Monitor */}
      <div className="rounded-lg border border-[#D6C19A]/35 bg-[#F7F5F0] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-[#B88940]">
              Astra Studio Pipeline Widget ({ASTRA_PIPELINE_PROJECT})
            </div>
            <div className="mt-0.5 text-sm font-semibold text-[#20201E]">
              Active Storefront Script &amp; Origin Bridge
            </div>
          </div>
          <span className={`rounded border px-2.5 py-1 font-mono-tabular text-[11px] uppercase ${statusBadgeClass}`}>
            {statusLabel}
          </span>
        </div>

        <div className="rounded border border-[#E8E3DA] bg-[#FFFFFF] p-2.5 font-mono-tabular text-[11px] text-[#66615A] break-all">
          {EMBED_SNIPPET}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono-tabular text-[#66615A]">
          <div className="rounded border border-[#E8E3DA] bg-[#FFFFFF]/70 px-3 py-2">
            <span className="text-[#20201E]">Allowed Pipeline Origin:</span>{' '}
            <span className="break-all">{ASTRA_PIPELINE_ORIGIN}</span>
          </div>
          <div className="rounded border border-[#E8E3DA] bg-[#FFFFFF]/70 px-3 py-2">
            <span className="text-[#20201E]">Runtime Window Bridge:</span>{' '}
            <span>window.SwapnoKutheir (read-only + UI actions)</span>
          </div>
        </div>

        {widgetTelemetry.status === 'error' && (
          <p className="rounded border border-[#D6C19A]/25 bg-[#D6C19A]/5 px-3 py-2 text-[11px] text-[#66615A]">
            The <code className="text-[#B88940]">widget.js</code> script is mounted in DOM with <code className="text-[#B88940]">data-project=&quot;{ASTRA_PIPELINE_PROJECT}&quot;</code>. Because <code className="text-[#B88940]">ais-dev-*.run.app</code> services use AI Studio session cookies, open the Astra Studio preview tab once in this browser or switch Astra Studio to a public shared endpoint if external visitors should execute it without an AI Studio session.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopySnippet()}
            className="inline-flex items-center gap-1.5 rounded border border-[#E8E3DA] px-3 py-1.5 text-xs text-[#20201E] hover:border-[#D6C19A] cursor-pointer"
          >
            {copiedSnippet ? <Check className="h-3.5 w-3.5 text-[#32856A]" /> : <Copy className="h-3.5 w-3.5 text-[#B88940]" />}
            {copiedSnippet ? 'Copied Script Tag' : 'Copy Script Tag'}
          </button>
          <button
            type="button"
            onClick={reloadAstraPipelineScript}
            className="inline-flex items-center gap-1.5 rounded border border-[#E8E3DA] px-3 py-1.5 text-xs text-[#20201E] hover:border-[#D6C19A] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#B88940]" />
            Re-run Pipeline Script
          </button>
          <button
            type="button"
            onClick={() => void handleVerifyHandshake()}
            disabled={checkingHandshake}
            className="inline-flex items-center gap-1.5 rounded bg-[#17243A] px-3 py-1.5 text-xs font-semibold text-[#F7F5F0] hover:bg-[#17243A] disabled:opacity-50 cursor-pointer"
          >
            <Activity className="h-3.5 w-3.5" />
            {checkingHandshake ? 'Verifying...' : 'Verify Storefront Handshake'}
          </button>
        </div>

        {handshakeResult && (
          <pre className="max-h-48 overflow-auto rounded border border-[#E8E3DA] bg-[#FFFFFF] p-3 font-mono-tabular text-[11px] text-[#66615A]">
            {JSON.stringify(handshakeResult, null, 2)}
          </pre>
        )}
      </div>

      {/* Installable PWA & Native Android APK Build Pipeline */}
      <div className="rounded-lg border border-[#E8E3DA] bg-[#F7F5F0] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-[#B88940]">
              Mobile App &amp; APK Release Track
            </div>
            <div className="mt-0.5 text-sm font-semibold text-[#20201E]">
              Installable PWA + Android APK (Capacitor / Bubblewrap TWA)
            </div>
          </div>
          <span className="rounded border border-[#32856A]/35 bg-[#32856A]/10 px-2.5 py-1 font-mono-tabular text-[11px] uppercase text-[#32856A]">
            Manifest &amp; Capacitor Ready
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono-tabular text-[11px] text-[#66615A]">
          <div className="rounded border border-[#E8E3DA] bg-[#FFFFFF]/70 px-3 py-2">
            <span className="text-[#20201E]">App Package ID:</span>{' '}
            <span>com.swapnokutheir.app</span>
          </div>
          <div className="rounded border border-[#E8E3DA] bg-[#FFFFFF]/70 px-3 py-2">
            <span className="text-[#20201E]">Web Manifest:</span>{' '}
            <span>/manifest.webmanifest</span>
          </div>
          <div className="rounded border border-[#E8E3DA] bg-[#FFFFFF]/70 px-3 py-2">
            <span className="text-[#20201E]">APK CLI Script:</span>{' '}
            <span>npm run apk:prepare</span>
          </div>
        </div>
        <p className="text-[11px] text-[#66615A] leading-relaxed">
          Full APK compilation steps (Capacitor Android Gradle wrapper or Bubblewrap TWA Play Store AAB) are documented in{' '}
          <code className="text-[#B88940]">MOBILE_APK_BUILD.md</code> alongside{' '}
          <code className="text-[#B88940]">capacitor.config.ts</code>.
        </p>
      </div>

      <div className="space-y-2">
        {integrations.map((intg) => (
          <div
            key={String(intg.id)}
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3 text-xs"
          >
            <div>
              <div className="font-semibold text-[#20201E]">{String(intg.name)}</div>
              <div className="text-[#66615A]">{String(intg.config_summary)}</div>
            </div>
            <span
              className={`font-mono-tabular uppercase ${
                intg.status === 'configured' ? 'text-[#32856A]' : 'text-[#B88940]'
              }`}
            >
              {String(intg.status)}
            </span>
          </div>
        ))}
      </div>

      <h3 className="text-sm font-semibold pt-2">Cloud Scheduled Jobs</h3>
      <div className="space-y-2">
        {jobs.map((j) => (
          <div
            key={String(j.id)}
            className="flex items-center justify-between rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3 text-xs font-mono-tabular"
          >
            <span>
              {String(j.job_type)} ({String(j.schedule_cron)}) · {String(j.status)}
            </span>
            <button
              type="button"
              onClick={() => onRunJob(String(j.id))}
              className="inline-flex items-center gap-1 rounded border border-[#E8E3DA] px-2.5 py-1 hover:border-[#D6C19A] cursor-pointer"
            >
              <Play className="h-3 w-3" /> Run Now
            </button>
          </div>
        ))}
      </div>

      {bridgeManifest && (
        <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-4 text-xs">
          <div className="font-semibold text-[#B88940] mb-2">
            Private Astra Bridge Contract (/api/v1/astra-bridge/manifest)
          </div>
          <pre className="overflow-auto font-mono-tabular text-[11px] text-[#66615A]">
            {JSON.stringify(bridgeManifest, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
