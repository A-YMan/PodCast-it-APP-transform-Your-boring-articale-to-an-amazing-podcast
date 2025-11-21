import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoaderProps {
  message: string;
  subMessage?: string;
}

const Loader: React.FC<LoaderProps> = ({ message, subMessage }) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] space-y-6 text-center p-8">
      <div className="relative">
        <div className="absolute inset-0 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-full blur-xl opacity-20 animate-pulse"></div>
        <Loader2 className="w-16 h-16 text-white animate-spin relative z-10" />
      </div>
      <div className="space-y-2">
        <h2 className="text-2xl font-bold text-white">{message}</h2>
        {subMessage && <p className="text-slate-400">{subMessage}</p>}
      </div>
    </div>
  );
};

export default Loader;
