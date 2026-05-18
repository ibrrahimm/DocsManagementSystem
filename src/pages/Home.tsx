import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Cpu,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Mail,
  PlayCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { apiUrl } from '../lib/api';
import { supabase } from '../lib/supabase';

type AttachmentBucket = 'cad' | 'boq' | 'compliance' | 'other';

interface EmailAttachment {
  filename: string;
  extension: string;
  bucket: AttachmentBucket;
  destination: string;
  size_label: string;
}

interface ComplianceItem {
  requirement: string;
  status: 'Compliant' | 'Review' | 'Missing';
  confidence: number;
}

interface ParsedRequest {
  id: string;
  subject: string;
  sender: string;
  received_at: string;
  relative_time: string;
  priority: 'normal' | 'high' | 'urgent';
  request_type: string;
  source_provider: 'mock' | 'graph' | 'imap';
  project_name: string;
  client_name: string;
  scope_summary: string;
  missing_items: string[];
  suggested_team: string;
  confidence_score: number;
  attachments: EmailAttachment[];
  compliance_matrix: ComplianceItem[];
}

interface ProviderStatus {
  name: 'mock' | 'graph' | 'imap';
  configured: boolean;
  available: boolean;
  reason?: string | null;
}

interface SyncResponse {
  provider: 'mock' | 'graph' | 'imap';
  fallback_used: boolean;
  synced_at: string;
  requests: ParsedRequest[];
  provider_status: ProviderStatus[];
}

interface HomeProps {
  publicDemo?: boolean;
}

const demoRequests: ParsedRequest[] = [
  {
    id: 'demo-1',
    subject: 'URGENT: RFP for Data Center Fire Alarm System',
    sender: 'john.smith@datacentersolutions.com',
    received_at: new Date().toISOString(),
    relative_time: '10 mins ago',
    priority: 'urgent',
    request_type: 'Fire Alarm',
    source_provider: 'mock',
    project_name: 'RFP for Data Center Fire Alarm System',
    client_name: 'Datacentersolutions',
    scope_summary:
      'Please review the attached BOQ, specifications, and CAD package for the fire alarm scope. Final response expected within 48 hours.',
    missing_items: [],
    suggested_team: 'Low Current Engineering',
    confidence_score: 98,
    attachments: [
      { filename: 'BOQ_Main_DC.xlsx', extension: '.xlsx', bucket: 'boq', destination: 'Cost Control Team', size_label: '412 KB' },
      { filename: 'Specs_Section_28.pdf', extension: '.pdf', bucket: 'compliance', destination: 'Technical Office', size_label: '1.2 MB' },
      { filename: 'Level_03_Fire_Alarm.dwg', extension: '.dwg', bucket: 'cad', destination: 'Design Team', size_label: '2.9 MB' },
    ],
    compliance_matrix: [
      { requirement: 'Technical specifications attached', status: 'Compliant', confidence: 97 },
      { requirement: 'Commercial BOQ available', status: 'Compliant', confidence: 95 },
      { requirement: 'Fire Alarm design references present', status: 'Compliant', confidence: 93 },
    ],
  },
  {
    id: 'demo-2',
    subject: 'Technical Study - HVAC Expansion Phase 2',
    sender: 'sarah.jones@primecontractor.co',
    received_at: new Date().toISOString(),
    relative_time: '1 hour ago',
    priority: 'high',
    request_type: 'HVAC',
    source_provider: 'mock',
    project_name: 'Technical Study - HVAC Expansion Phase 2',
    client_name: 'Primecontractor',
    scope_summary:
      'Sharing phase 2 HVAC documents for pricing and compliance review. Commercial sheet still needs validation before issuance.',
    missing_items: ['Commercial BOQ available'],
    suggested_team: 'Technical Office',
    confidence_score: 86,
    attachments: [
      { filename: 'HVAC_DesignBrief.pdf', extension: '.pdf', bucket: 'compliance', destination: 'Technical Office', size_label: '860 KB' },
      { filename: 'Phase2_Drawings.dxf', extension: '.dxf', bucket: 'cad', destination: 'Design Team', size_label: '3.4 MB' },
    ],
    compliance_matrix: [
      { requirement: 'Technical specifications attached', status: 'Compliant', confidence: 97 },
      { requirement: 'Commercial BOQ available', status: 'Review', confidence: 61 },
      { requirement: 'HVAC design references present', status: 'Compliant', confidence: 90 },
    ],
  },
];

const demoProviderStatus: ProviderStatus[] = [
  { name: 'mock', configured: true, available: true },
  { name: 'graph', configured: false, available: false, reason: 'Waiting for enterprise Graph credentials' },
  { name: 'imap', configured: false, available: false, reason: 'Waiting for mailbox host and credentials' },
];

const Home: React.FC<HomeProps> = ({ publicDemo = false }) => {
  const [requests, setRequests] = useState<ParsedRequest[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [provider, setProvider] = useState<'mock' | 'graph' | 'imap' | null>(null);
  const [fallbackUsed, setFallbackUsed] = useState(false);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [demoStep, setDemoStep] = useState(0);

  const demoSteps = [
    {
      title: 'Sync Inbound Requests',
      description: 'Connect Outlook or Gmail and pull new technical studies into the queue in one click.',
      accent: 'text-blue-400',
    },
    {
      title: 'Parse Scope & Attachments',
      description: 'Extract project context, detect urgency, and auto-sort BOQ, CAD, and specs by extension.',
      accent: 'text-emerald-400',
    },
    {
      title: 'Generate Compliance Matrix',
      description: 'Draft requirements coverage instantly so estimators review only the exceptions.',
      accent: 'text-purple-400',
    },
    {
      title: 'Approve & Route',
      description: 'Push structured work into Jira or Asana and prepare a reply for missing inputs.',
      accent: 'text-amber-400',
    },
  ];

  const activeRequest = useMemo(
    () => requests.find((item) => item.id === activeRequestId) ?? null,
    [activeRequestId, requests]
  );

  const bucketMeta: Record<AttachmentBucket, { label: string; cardClass: string; iconClass: string }> = {
    boq: {
      label: 'Estimation Bucket',
      cardClass: 'border-emerald-500/20',
      iconClass: 'text-emerald-400 bg-emerald-500/10',
    },
    compliance: {
      label: 'Compliance Bucket',
      cardClass: 'border-blue-500/20',
      iconClass: 'text-blue-400 bg-blue-500/10',
    },
    cad: {
      label: 'Engineering CAD Bucket',
      cardClass: 'border-purple-500/20',
      iconClass: 'text-purple-400 bg-purple-500/10',
    },
    other: {
      label: 'Operations Bucket',
      cardClass: 'border-zinc-700',
      iconClass: 'text-zinc-300 bg-zinc-800',
    },
  };

  const handleSync = useCallback(async () => {
    setSyncing(true);
    setSyncError(null);

    try {
      if (publicDemo) {
        setRequests(demoRequests);
        setProvider('mock');
        setFallbackUsed(true);
        setProviderStatus(demoProviderStatus);
        setActiveRequestId((current) => current ?? demoRequests[0]?.id ?? null);
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error('Please sign in to synchronize inbound requests.');
      }

      const response = await fetch(apiUrl('/api/email/sync'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          provider: 'auto',
          limit: 6,
        }),
      });

      const payload = (await response.json()) as SyncResponse | { detail?: string };
      if (!response.ok) {
        throw new Error('detail' in payload && payload.detail ? payload.detail : 'Sync failed');
      }

      const syncPayload = payload as SyncResponse;
      setRequests(syncPayload.requests);
      setProvider(syncPayload.provider);
      setFallbackUsed(syncPayload.fallback_used);
      setProviderStatus(syncPayload.provider_status);
      setActiveRequestId((current) => current ?? syncPayload.requests[0]?.id ?? null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to sync inbound requests';
      setSyncError(message);
    } finally {
      setSyncing(false);
    }
  }, [publicDemo]);

  useEffect(() => {
    handleSync();
  }, [handleSync]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setDemoStep((current) => (current + 1) % demoSteps.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [demoSteps.length]);

  useEffect(() => {
    if (!activeRequestId && requests.length > 0) {
      setActiveRequestId(requests[0].id);
    }
  }, [activeRequestId, requests]);

  return (
    <div className="h-full flex flex-col md:flex-row overflow-hidden bg-zinc-950 text-zinc-100">
      {/* Left Pane: Inbound Feed */}
      <div className="w-full md:w-1/3 lg:w-96 border-r border-zinc-800 flex flex-col bg-zinc-900/50">
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-emerald-400" />
            <h2 className="font-bold text-lg text-white tracking-tight">Inbound Queue</h2>
          </div>
          <button 
            onClick={handleSync}
            disabled={syncing}
            className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-zinc-400 hover:text-emerald-400 transition-colors"
          >
            <RefreshCw className={cn("w-4 h-4", syncing && "animate-spin text-emerald-400")} />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-zinc-800 bg-zinc-950/40">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-500 uppercase tracking-[0.2em]">Provider</span>
            <span className="font-mono text-emerald-400">{provider ?? 'syncing...'}</span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-zinc-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            {publicDemo
              ? 'Public demo mode active for frictionless product walkthrough'
              : fallbackUsed
                ? 'Mock fallback active for demo continuity'
                : 'Live provider available'}
          </div>
          {syncError && (
            <div className="mt-3 rounded-lg border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {syncError}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {requests.map((req) => (
            <div
              key={req.id}
              onClick={() => setActiveRequestId(req.id)}
              className={cn(
                "p-4 rounded-xl border cursor-pointer transition-all duration-200 group",
                activeRequestId === req.id
                  ? "bg-zinc-800 border-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.1)]"
                  : "bg-zinc-900/50 border-zinc-800 hover:border-zinc-700"
              )}
            >
              <div className="flex justify-between items-start mb-2">
                <span
                  className={cn(
                    "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full",
                    req.priority === 'urgent'
                      ? 'bg-rose-500/20 text-rose-400'
                      : req.priority === 'high'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-emerald-500/20 text-emerald-400'
                  )}
                >
                  {req.priority}
                </span>
                <span className="text-xs text-zinc-500">{req.relative_time}</span>
              </div>
              <h3
                className={cn(
                  "font-semibold text-sm mb-1 line-clamp-2",
                  activeRequestId === req.id ? "text-emerald-50" : "text-zinc-300"
                )}
              >
                {req.subject}
              </h3>
              <p className="text-xs text-zinc-500 truncate">{req.sender}</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
                <span>{req.request_type}</span>
                <span>{req.attachments.length} file(s)</span>
              </div>
            </div>
          ))}
          {!syncing && requests.length === 0 && !syncError && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-sm text-zinc-400">
              No inbound requests found yet. Run sync to refresh the queue.
            </div>
          )}
        </div>
      </div>

      {/* Right Pane: Extraction Hub */}
      <div className="flex-1 flex flex-col overflow-hidden bg-zinc-950 relative">
        {/* Background glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-emerald-500/5 blur-[120px] rounded-full pointer-events-none" />

        {activeRequest ? (
          <>
            <div className="p-8 border-b border-zinc-800/50 backdrop-blur-sm z-10 flex justify-between items-end gap-6">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Zap className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-mono text-emerald-400 uppercase tracking-widest">Extraction Hub</span>
                </div>
                <h1 className="text-2xl font-bold text-white tracking-tight">{activeRequest.project_name}</h1>
                <p className="text-sm text-zinc-400 mt-1">
                  Intercepted via {activeRequest.source_provider.toUpperCase()} • Confidence Score:{' '}
                  <span className="text-emerald-400 font-bold">{activeRequest.confidence_score}%</span>
                </p>
              </div>
              <div className="flex gap-3 shrink-0">
                <button className="px-4 py-2 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-300 rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400" />
                  Flag Missing Info
                </button>
                <button className="px-6 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-lg text-sm font-bold transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_30px_rgba(16,185,129,0.5)] flex items-center gap-2">
                  Approve & Route
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-8 z-10">
              <div className="max-w-6xl mx-auto grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6">
                <div className="space-y-6">
                {/* Parsed Scope Card */}
                <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-6 backdrop-blur-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                      <Cpu className="w-5 h-5 text-blue-400" />
                      Parsed Project Scope
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-zinc-950 rounded-xl border border-zinc-800/50">
                      <span className="text-xs text-zinc-500 uppercase font-bold tracking-wider">Client / Domain</span>
                      <p className="text-sm text-zinc-200 mt-1 font-medium">{activeRequest.client_name}</p>
                    </div>
                    <div className="p-4 bg-zinc-950 rounded-xl border border-zinc-800/50">
                      <span className="text-xs text-zinc-500 uppercase font-bold tracking-wider">Required Discipline</span>
                      <p className="text-sm text-emerald-400 mt-1 font-medium">{activeRequest.request_type}</p>
                    </div>
                    <div className="p-4 bg-zinc-950 rounded-xl border border-zinc-800/50">
                      <span className="text-xs text-zinc-500 uppercase font-bold tracking-wider">Scope Summary</span>
                      <p className="text-sm text-zinc-300 mt-1 font-medium">{activeRequest.scope_summary}</p>
                    </div>
                    <div className="p-4 bg-zinc-950 rounded-xl border border-zinc-800/50">
                      <span className="text-xs text-zinc-500 uppercase font-bold tracking-wider">Auto-Assigned To</span>
                      <p className="text-sm text-zinc-200 mt-1 font-medium flex items-center gap-2">
                        <div className="w-4 h-4 bg-blue-500 rounded-full" /> {activeRequest.suggested_team}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Auto-Categorized Attachments */}
                <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-6 backdrop-blur-sm">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                      <FolderTree className="w-5 h-5 text-emerald-400" />
                      Auto-Categorized Files
                    </h3>
                    <span className="text-xs text-zinc-400">Filtered by Rules Engine</span>
                  </div>
                  
                  <div className="space-y-4">
                    {activeRequest.attachments.map((attachment) => {
                      const meta = bucketMeta[attachment.bucket];
                      const Icon = attachment.bucket === 'boq' ? FileSpreadsheet : FileText;
                      return (
                        <div
                          key={`${activeRequest.id}-${attachment.filename}`}
                          className={cn(
                            'flex items-center p-3 bg-zinc-950 border rounded-xl',
                            meta.cardClass
                          )}
                        >
                          <div className={cn('p-2 rounded-lg mr-4', meta.iconClass)}>
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="flex-1">
                            <h4 className="text-sm font-bold text-zinc-100">{meta.label} ({attachment.extension})</h4>
                            <p className="text-xs text-zinc-500">Routing to: {attachment.destination}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-mono text-zinc-300">{attachment.filename}</p>
                            <p className="text-xs text-emerald-400 font-bold">{attachment.size_label}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Compliance Matrix Draft */}
                <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-6 backdrop-blur-sm">
                  <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
                    <CheckCircle2 className="w-5 h-5 text-purple-400" />
                    Generated Compliance Matrix
                  </h3>
                  <div className="w-full bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-zinc-900/50 border-b border-zinc-800">
                        <tr>
                          <th className="px-4 py-3 font-medium text-zinc-400">Requirement</th>
                          <th className="px-4 py-3 font-medium text-zinc-400">Status</th>
                          <th className="px-4 py-3 font-medium text-zinc-400">Confidence</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800">
                        {activeRequest.compliance_matrix.map((item) => (
                          <tr key={`${activeRequest.id}-${item.requirement}`}>
                            <td className="px-4 py-3 text-zinc-300">{item.requirement}</td>
                            <td
                              className={cn(
                                'px-4 py-3 font-medium',
                                item.status === 'Compliant'
                                  ? 'text-emerald-400'
                                  : item.status === 'Review'
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                              )}
                            >
                              {item.status}
                            </td>
                            <td className="px-4 py-3 text-zinc-500 font-mono">{item.confidence}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                </div>

                <div className="space-y-6">
                  <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 backdrop-blur-sm overflow-hidden">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <PlayCircle className="w-5 h-5 text-emerald-400" />
                        <h3 className="text-lg font-bold text-white">Mini Demo Reel</h3>
                      </div>
                      <span className="text-xs uppercase tracking-[0.2em] text-zinc-500">Sales Story</span>
                    </div>

                    <div className="rounded-2xl border border-zinc-800 bg-[linear-gradient(135deg,rgba(16,185,129,0.08),rgba(59,130,246,0.07),rgba(168,85,247,0.08))] p-5 min-h-[260px] flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-zinc-400">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                          Automated Workflow Storyboard
                        </div>
                        <h4 className={cn('mt-4 text-xl font-bold', demoSteps[demoStep].accent)}>
                          {demoSteps[demoStep].title}
                        </h4>
                        <p className="mt-3 text-sm leading-6 text-zinc-300">
                          {demoSteps[demoStep].description}
                        </p>
                      </div>

                      <div className="mt-8 space-y-3">
                        <div className="flex items-center justify-between text-xs text-zinc-400">
                          <span>Workflow Progress</span>
                          <span>{demoStep + 1} / {demoSteps.length}</span>
                        </div>
                        <div className="flex gap-2">
                          {demoSteps.map((step, index) => (
                            <div key={step.title} className="h-1.5 flex-1 rounded-full bg-zinc-800 overflow-hidden">
                              <div
                                className={cn(
                                  'h-full rounded-full transition-all duration-500',
                                  index <= demoStep ? 'w-full bg-emerald-400' : 'w-0 bg-emerald-400'
                                )}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 backdrop-blur-sm">
                    <div className="flex items-center gap-2 mb-4">
                      <Clock3 className="w-5 h-5 text-blue-400" />
                      <h3 className="text-lg font-bold text-white">Operational ROI</h3>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3">
                        <span className="text-zinc-500">Time Saved</span>
                        <p className="mt-1 font-semibold text-emerald-300">Hours to seconds for first-pass triage</p>
                      </div>
                      <div className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3">
                        <span className="text-zinc-500">Accuracy Gain</span>
                        <p className="mt-1 font-semibold text-blue-300">Consistent routing by attachment and intent</p>
                      </div>
                      <div className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3">
                        <span className="text-zinc-500">Commercial Lift</span>
                        <p className="mt-1 font-semibold text-purple-300">Faster replies and higher proposal win-rate potential</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-5 backdrop-blur-sm">
                    <div className="flex items-center gap-2 mb-4">
                      <ChevronRight className="w-5 h-5 text-emerald-400" />
                      <h3 className="text-lg font-bold text-white">Provider Readiness</h3>
                    </div>
                    <div className="space-y-3">
                      {providerStatus.map((item) => (
                        <div key={item.name} className="flex items-start justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3">
                          <div>
                            <p className="font-medium text-zinc-200 uppercase">{item.name}</p>
                            <p className="text-xs text-zinc-500 mt-1">
                              {item.available ? 'Ready for sync' : item.reason ?? 'Not configured'}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide',
                              item.available
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-zinc-800 text-zinc-400'
                            )}
                          >
                            {item.available ? 'Ready' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-zinc-500">
            Select a request from the queue to start extraction.
          </div>
        )}
      </div>
    </div>
  );
};

export default Home;
