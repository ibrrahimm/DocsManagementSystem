import React from 'react';
import { Construction } from 'lucide-react';

interface EmptyProps {
  title?: string;
  description?: string;
}

const Empty: React.FC<EmptyProps> = ({ 
  title = "Under Construction", 
  description = "We're working hard to bring you this feature. Stay tuned!" 
}) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8 bg-white rounded-xl border border-zinc-200 shadow-sm">
      <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-6">
        <Construction className="w-8 h-8 text-blue-600" />
      </div>
      <h2 className="text-2xl font-bold text-zinc-900 mb-2">{title}</h2>
      <p className="text-zinc-500 max-w-md mx-auto">
        {description}
      </p>
    </div>
  );
};

export default Empty;
