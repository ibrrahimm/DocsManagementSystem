import React, { useState } from 'react';
import { apiUrl } from '../lib/api';
import { supabase } from '../lib/supabase';
import { 
  Calculator, 
  FileSpreadsheet, 
  Download, 
  Settings2,
  Table as TableIcon,
  Plus,
  Trash2,
  Save,
  Loader2
} from 'lucide-react';

interface BOQItem {
  id: string;
  description: string;
  unit: string;
  quantity: number;
  unit_price: number;
  total: number;
}

const BOQGenerator: React.FC = () => {
  const [items, setItems] = useState<BOQItem[]>([
    { id: '1', description: 'Centrifugal Pump X200', unit: 'Set', quantity: 2, unit_price: 1500, total: 3000 },
    { id: '2', description: 'Control Panel V3', unit: 'Set', quantity: 1, unit_price: 2500, total: 2500 },
    { id: '3', description: 'Installation Materials', unit: 'Lot', quantity: 1, unit_price: 800, total: 800 },
  ]);
  const [saving, setSaving] = useState(false);

  const updateItem = (id: string, field: keyof BOQItem, value: string | number) => {
    setItems(items.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value };
        if (field === 'quantity' || field === 'unit_price') {
          updatedItem.total = Number(updatedItem.quantity) * Number(updatedItem.unit_price);
        }
        return updatedItem;
      }
      return item;
    }));
  };

  const addItem = () => {
    const newItem: BOQItem = {
      id: Math.random().toString(36).substring(2),
      description: '',
      unit: 'Nos',
      quantity: 1,
      unit_price: 0,
      total: 0
    };
    setItems([...items, newItem]);
  };

  const removeItem = (id: string) => {
    setItems(items.filter(item => item.id !== id));
  };

  const grandTotal = items.reduce((sum, item) => sum + item.total, 0);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        alert('Please login first');
        return;
      }

      // 1. Create a proposal container first (Required by foreign key)
      const { data: proposal, error: propError } = await supabase
        .from('proposals')
        .insert({
          title: `BOQ - ${new Date().toLocaleDateString()}`,
          user_id: session.user.id,
          status: 'draft',
          configuration: { type: 'boq_only' }
        })
        .select()
        .single();

      if (propError) throw propError;

      // 2. Generate BOQ
      const response = await fetch(apiUrl('/api/boq/generate'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          proposal_id: proposal.id,
          items: items.map(item => ({
            description: item.description,
            unit: item.unit,
            quantity: item.quantity,
            unit_price: item.unit_price
          }))
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Generation failed');
      }

      alert('BOQ generated and saved successfully!');
    } catch (error) {
      console.error('Error saving BOQ:', error);
      alert('Failed to save BOQ: ' + (error instanceof Error ? error.message : 'Unknown error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-zinc-900">BOQ Generator</h1>
          <p className="text-zinc-500 mt-1">Configure and generate a professional Bill of Quantities table.</p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 border border-zinc-200 rounded-lg font-medium text-zinc-600 hover:bg-zinc-50 transition-colors flex items-center gap-2"
          >
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            Save Draft
          </button>
          <button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2">
            <Download className="w-5 h-5" />
            Export BOQ
          </button>
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-6 border-b border-zinc-100 bg-zinc-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TableIcon className="w-5 h-5 text-blue-600" />
            <h2 className="font-bold text-zinc-900">Summary Table</h2>
          </div>
          <button 
            onClick={addItem}
            className="text-sm font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <Plus className="w-4 h-4" /> Add Item
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50/50 border-b border-zinc-100">
                <th className="px-6 py-3 text-xs font-bold text-zinc-500 uppercase tracking-wider w-16">Item #</th>
                <th className="px-6 py-3 text-xs font-bold text-zinc-500 uppercase tracking-wider">Description</th>
                <th className="px-6 py-3 text-xs font-bold text-zinc-500 uppercase tracking-wider w-24">Unit</th>
                <th className="px-6 py-3 text-xs font-bold text-zinc-500 uppercase tracking-wider w-24">Qty</th>
                <th className="px-6 py-3 text-xs font-bold text-zinc-500 uppercase tracking-wider w-32">Unit Price</th>
                <th className="px-6 py-3 text-xs font-bold text-zinc-500 uppercase tracking-wider w-32">Total</th>
                <th className="px-6 py-3 text-xs font-bold text-zinc-500 uppercase tracking-wider w-16"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {items.map((item, index) => (
                <tr key={item.id} className="group hover:bg-zinc-50/50 transition-colors">
                  <td className="px-6 py-4 text-sm text-zinc-500 font-medium">{index + 1}</td>
                  <td className="px-6 py-4">
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                      className="w-full bg-transparent border-none focus:ring-0 text-sm font-medium text-zinc-900 outline-none p-0"
                      placeholder="Enter description..."
                    />
                  </td>
                  <td className="px-6 py-4">
                    <input
                      type="text"
                      value={item.unit}
                      onChange={(e) => updateItem(item.id, 'unit', e.target.value)}
                      className="w-full bg-transparent border-none focus:ring-0 text-sm text-zinc-600 outline-none p-0"
                    />
                  </td>
                  <td className="px-6 py-4">
                    <input
                      type="number"
                      value={item.quantity}
                      onChange={(e) => updateItem(item.id, 'quantity', parseInt(e.target.value) || 0)}
                      className="w-full bg-transparent border-none focus:ring-0 text-sm text-zinc-900 font-bold outline-none p-0"
                    />
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1">
                      <span className="text-zinc-400 text-sm">$</span>
                      <input
                        type="number"
                        value={item.unit_price}
                        onChange={(e) => updateItem(item.id, 'unit_price', parseFloat(e.target.value) || 0)}
                        className="w-full bg-transparent border-none focus:ring-0 text-sm text-zinc-900 font-bold outline-none p-0"
                      />
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm font-bold text-zinc-900">
                    ${item.total.toLocaleString()}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button 
                      onClick={() => removeItem(item.id)}
                      className="text-zinc-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-zinc-50/50">
                <td colSpan={5} className="px-6 py-4 text-right font-bold text-zinc-900">Grand Total</td>
                <td className="px-6 py-4 text-lg font-black text-blue-600">
                  ${grandTotal.toLocaleString()}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Advanced Config */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <Calculator className="w-5 h-5 text-zinc-400" />
            <h3 className="font-bold text-zinc-900">Pricing Rules</h3>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-600">Include VAT (15%)</span>
              <div className="w-8 h-4 bg-zinc-200 rounded-full relative cursor-pointer">
                <div className="absolute left-1 top-1 w-2 h-2 bg-white rounded-full" />
              </div>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-600">Apply Group Discount</span>
              <div className="w-8 h-4 bg-zinc-200 rounded-full relative cursor-pointer">
                <div className="absolute left-1 top-1 w-2 h-2 bg-white rounded-full" />
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <Settings2 className="w-5 h-5 text-zinc-400" />
            <h3 className="font-bold text-zinc-900">Table Styling</h3>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button className="px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs font-medium hover:bg-zinc-100 transition-colors">
              Classic Blue
            </button>
            <button className="px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs font-medium hover:bg-zinc-100 transition-colors">
              Minimal Gray
            </button>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-zinc-200 shadow-sm flex flex-col justify-center items-center text-center space-y-2">
          <FileSpreadsheet className="w-8 h-8 text-green-500" />
          <h3 className="font-bold text-zinc-900">Excel Sync</h3>
          <p className="text-xs text-zinc-500">Auto-sync with connected project spreadsheet</p>
          <button className="text-blue-600 text-xs font-bold hover:underline mt-2">Configure Sync</button>
        </div>
      </div>
    </div>
  );
};

export default BOQGenerator;
