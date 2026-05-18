import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { apiUrl } from '../lib/api';
import { 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  GripVertical, 
  FileText, 
  Loader2,
  Wand2
} from 'lucide-react';

interface Document {
  id: string;
  filename: string;
  category: string;
}

interface SelectedItem extends Document {
  quantity: number;
}

const ProposalBuilder: React.FC = () => {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [selectedItems, setSelectedItems] = useState<SelectedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [merging, setMerging] = useState(false);
  const [title, setTitle] = useState('');

  useEffect(() => {
    const fetchDocuments = async () => {
      try {
        const { data, error } = await supabase
          .from('documents')
          .select('*')
          .order('filename');
        if (error) throw error;
        setDocuments(data || []);
      } catch (error) {
        console.error('Error fetching documents:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchDocuments();
  }, []);

  const addToSelected = (doc: Document) => {
    if (selectedItems.find(item => item.id === doc.id)) return;
    setSelectedItems([...selectedItems, { ...doc, quantity: 1 }]);
  };

  const removeFromSelected = (id: string) => {
    setSelectedItems(selectedItems.filter(item => item.id !== id));
  };

  const updateQuantity = (id: string, delta: number) => {
    setSelectedItems(selectedItems.map(item => {
      if (item.id === id) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const handleMerge = async () => {
    if (selectedItems.length === 0) return;
    setMerging(true);
    try {
      // In a real app, this would call the FastAPI backend
      // Since we're in a demo environment, we'll simulate the process
      const documentIds = selectedItems.map(item => item.id);
      const quantities = selectedItems.reduce((acc, item) => ({ ...acc, [item.id]: item.quantity }), {});
      
      const response = await fetch(apiUrl('/api/documents/merge'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${ (await supabase.auth.getSession()).data.session?.access_token }`
        },
        body: JSON.stringify({
          document_ids: documentIds,
          quantities: quantities,
          options: { title: title || 'New Proposal', page_breaks: true }
        })
      });

      if (!response.ok) throw new Error('Merge failed');
      
      alert('Proposal generated successfully!');
      setSelectedItems([]);
      setTitle('');
    } catch (error) {
      console.error('Error merging:', error);
      alert('Failed to generate proposal');
    } finally {
      setMerging(false);
    }
  };

  const filteredDocs = documents.filter(doc => 
    doc.filename.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-zinc-900">Proposal Builder</h1>
          <p className="text-zinc-500 mt-1">Assemble modular documents into a professional technical proposal.</p>
        </div>
        <button 
          onClick={handleMerge}
          disabled={selectedItems.length === 0 || merging}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 disabled:opacity-50"
        >
          {merging ? <Loader2 className="w-5 h-5 animate-spin" /> : <Wand2 className="w-5 h-5" />}
          Generate Proposal
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Product Selection */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-zinc-900">Available Products</h2>
            <span className="text-xs font-medium text-zinc-400 uppercase tracking-wider">
              {filteredDocs.length} Documents
            </span>
          </div>
          
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-zinc-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden divide-y divide-zinc-100 max-h-[600px] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="p-8 text-center text-zinc-500">No products found</div>
            ) : (
              filteredDocs.map((doc) => (
                <div key={doc.id} className="p-4 flex items-center justify-between hover:bg-zinc-50 transition-colors group">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">{doc.filename}</p>
                      <p className="text-xs text-zinc-500">{doc.category}</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => addToSelected(doc)}
                    className="p-2 text-zinc-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Selected Products & Configuration */}
        <div className="space-y-6">
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-zinc-900">Selected Components</h2>
            <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden min-h-[400px]">
              {selectedItems.length === 0 ? (
                <div className="p-12 text-center flex flex-col items-center justify-center h-full">
                  <FileText className="w-12 h-12 text-zinc-200 mb-4" />
                  <p className="text-zinc-500">No products selected yet.</p>
                  <p className="text-xs text-zinc-400 mt-1">Add components from the left to start building.</p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {selectedItems.map((item) => (
                    <div key={item.id} className="p-4 flex items-center gap-4">
                      <div className="cursor-grab text-zinc-300 hover:text-zinc-400">
                        <GripVertical className="w-5 h-5" />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-zinc-900 truncate">{item.filename}</p>
                        <p className="text-xs text-zinc-500">{item.category}</p>
                      </div>
                      <div className="flex items-center gap-3 bg-zinc-50 rounded-lg p-1 border border-zinc-100">
                        <button 
                          onClick={() => updateQuantity(item.id, -1)}
                          className="p-1 text-zinc-500 hover:text-blue-600 transition-colors"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="text-xs font-bold w-4 text-center">{item.quantity}</span>
                        <button 
                          onClick={() => updateQuantity(item.id, 1)}
                          className="p-1 text-zinc-500 hover:text-blue-600 transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      <button 
                        onClick={() => removeFromSelected(item.id)}
                        className="p-2 text-zinc-400 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4 pt-6 border-t border-zinc-200">
            <h2 className="text-lg font-bold text-zinc-900">Configuration</h2>
            <div className="bg-zinc-50 p-6 rounded-xl border border-zinc-100 space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">Proposal Title</label>
                <input
                  type="text"
                  placeholder="e.g., Technical Proposal - Project X"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-4 py-2 bg-white border border-zinc-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-zinc-700">Add Page Breaks between sections</span>
                <div className="w-10 h-5 bg-blue-600 rounded-full relative cursor-pointer">
                  <div className="absolute right-1 top-1 w-3 h-3 bg-white rounded-full" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProposalBuilder;
