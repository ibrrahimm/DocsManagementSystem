import React, { useState } from 'react';
import { 
  GitMerge, 
  FolderTree, 
  BellRing,
  Plus,
  Trash2,
  CheckCircle2,
  Save,
  Clock,
  AlertTriangle
} from 'lucide-react';
import { cn } from '../lib/utils';

const Settings: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'routing' | 'triggers'>('routing');

  // Mock state for File Routing
  const [buckets, setBuckets] = useState([
    { id: 1, name: 'Engineering CAD', extensions: '.dwg, .dxf, .rvt', destination: 'Design Team (Jira)' },
    { id: 2, name: 'Estimation & BOQ', extensions: '.xlsx, .csv, .xls', destination: 'Cost Control (Asana)' },
    { id: 3, name: 'Compliance Specs', extensions: '.pdf, .docx', destination: 'Technical Office' },
  ]);

  // Mock state for Rules Engine
  const [rules, setRules] = useState([
    { id: 1, type: 'Priority', condition: 'IF email contains "Urgent" OR domain is "vip-client.com"', action: 'Flag Red & Send Push Notification', active: true },
    { id: 2, type: 'Routing', condition: 'IF request category is "Fire Alarm"', action: 'Assign to Low Current Lead', active: true },
    { id: 3, type: 'Deadline', condition: 'IF Proposal is "Draft" > 48 hours', action: 'Auto-email Estimator', active: false },
  ]);

  return (
    <div className="space-y-8 max-w-5xl mx-auto text-zinc-100">
      <div>
        <h1 className="text-3xl font-bold text-white tracking-tight">Rules Engine & Routing</h1>
        <p className="text-zinc-400 mt-1">Configure automation triggers, file categorization, and automated workflows.</p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-800">
        <button
          onClick={() => setActiveTab('routing')}
          className={cn(
            "px-6 py-3 font-medium text-sm transition-all duration-200 border-b-2",
            activeTab === 'routing' 
              ? "border-emerald-400 text-emerald-400" 
              : "border-transparent text-zinc-400 hover:text-zinc-200"
          )}
        >
          <div className="flex items-center gap-2">
            <FolderTree className="w-4 h-4" />
            File Extension Routing
          </div>
        </button>
        <button
          onClick={() => setActiveTab('triggers')}
          className={cn(
            "px-6 py-3 font-medium text-sm transition-all duration-200 border-b-2",
            activeTab === 'triggers' 
              ? "border-emerald-400 text-emerald-400" 
              : "border-transparent text-zinc-400 hover:text-zinc-200"
          )}
        >
          <div className="flex items-center gap-2">
            <GitMerge className="w-4 h-4" />
            Custom Triggers (If-This-Then-That)
          </div>
        </button>
      </div>

      {/* Tab Content: Routing */}
      {activeTab === 'routing' && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="flex justify-between items-center bg-zinc-900/50 p-4 rounded-xl border border-zinc-800">
            <div>
              <h2 className="text-lg font-bold text-white">File Categorization Buckets</h2>
              <p className="text-sm text-zinc-400">Map file extensions to specific operational teams or platforms.</p>
            </div>
            <button className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
              <Plus className="w-4 h-4" /> Add Bucket
            </button>
          </div>

          <div className="grid gap-4">
            {buckets.map((bucket) => (
              <div key={bucket.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex items-center gap-6 group hover:border-emerald-500/30 transition-all">
                <div className="p-3 bg-zinc-950 rounded-lg border border-zinc-800 group-hover:border-emerald-500/30">
                  <FolderTree className="w-6 h-6 text-emerald-400" />
                </div>
                
                <div className="flex-1 grid grid-cols-3 gap-4">
                  <div>
                    <label className="text-[10px] uppercase font-bold tracking-wider text-zinc-500">Bucket Name</label>
                    <input 
                      type="text" 
                      defaultValue={bucket.name}
                      className="w-full bg-transparent border-b border-zinc-800 focus:border-emerald-400 text-sm font-medium text-white outline-none py-1 mt-1 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold tracking-wider text-zinc-500">Extensions (Comma separated)</label>
                    <input 
                      type="text" 
                      defaultValue={bucket.extensions}
                      className="w-full bg-transparent border-b border-zinc-800 focus:border-emerald-400 text-sm font-mono text-emerald-100 outline-none py-1 mt-1 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold tracking-wider text-zinc-500">Routing Destination</label>
                    <select className="w-full bg-transparent border-b border-zinc-800 focus:border-emerald-400 text-sm font-medium text-zinc-300 outline-none py-1 mt-1 transition-colors appearance-none cursor-pointer">
                      <option className="bg-zinc-900">{bucket.destination}</option>
                      <option className="bg-zinc-900">Procurement (Trello)</option>
                      <option className="bg-zinc-900">Do Not Route (Archive)</option>
                    </select>
                  </div>
                </div>

                <button className="p-2 text-zinc-600 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-4">
            <button className="px-6 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-lg text-sm font-bold transition-all shadow-[0_0_20px_rgba(16,185,129,0.2)] flex items-center gap-2">
              <Save className="w-4 h-4" /> Save Routing Configuration
            </button>
          </div>
        </div>
      )}

      {/* Tab Content: Triggers */}
      {activeTab === 'triggers' && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="flex justify-between items-center bg-zinc-900/50 p-4 rounded-xl border border-zinc-800">
            <div>
              <h2 className="text-lg font-bold text-white">Automation Triggers</h2>
              <p className="text-sm text-zinc-400">Set up custom 'If-This-Then-That' rules for inbound requests.</p>
            </div>
            <button className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 rounded-lg text-sm font-bold transition-colors flex items-center gap-2 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
              <Plus className="w-4 h-4" /> Create Rule
            </button>
          </div>

          <div className="grid gap-4">
            {rules.map((rule) => (
              <div key={rule.id} className={cn(
                "bg-zinc-900 border rounded-xl p-5 transition-all",
                rule.active ? "border-zinc-700" : "border-zinc-800 opacity-60"
              )}>
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-2">
                    {rule.type === 'Priority' && <AlertTriangle className="w-4 h-4 text-rose-400" />}
                    {rule.type === 'Routing' && <GitMerge className="w-4 h-4 text-blue-400" />}
                    {rule.type === 'Deadline' && <Clock className="w-4 h-4 text-amber-400" />}
                    <span className="text-sm font-bold text-white uppercase tracking-wider">{rule.type} Trigger</span>
                  </div>
                  
                  {/* Toggle Switch */}
                  <div className={cn(
                    "w-10 h-5 rounded-full relative cursor-pointer transition-colors",
                    rule.active ? "bg-emerald-500" : "bg-zinc-700"
                  )}>
                    <div className={cn(
                      "absolute top-1 w-3 h-3 bg-zinc-950 rounded-full transition-all",
                      rule.active ? "right-1" : "left-1"
                    )} />
                  </div>
                </div>

                <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-4 font-mono text-sm space-y-2">
                  <div className="flex gap-4">
                    <span className="text-rose-400 font-bold w-8">IF</span>
                    <span className="text-zinc-300">{rule.condition}</span>
                  </div>
                  <div className="flex gap-4">
                    <span className="text-emerald-400 font-bold w-8">THEN</span>
                    <span className="text-zinc-300">{rule.action}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
