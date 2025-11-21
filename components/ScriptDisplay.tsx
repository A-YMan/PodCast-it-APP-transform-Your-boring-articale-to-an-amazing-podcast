import React from 'react';
import { ScriptLine } from '../types';

interface ScriptDisplayProps {
  line: ScriptLine | null;
}

const ScriptDisplay: React.FC<ScriptDisplayProps> = ({ line }) => {
  if (!line) return (
    <div className="h-32 flex items-center justify-center text-slate-500 italic">
      Waiting for conversation to start...
    </div>
  );

  return (
    <div className="bg-slate-800/50 backdrop-blur-md border border-slate-700 rounded-2xl p-6 shadow-xl max-w-2xl mx-auto min-h-[160px] flex flex-col justify-center transition-all duration-300">
      <h3 className={`text-sm font-bold uppercase tracking-wider mb-2 ${line.speaker === 'Host' ? 'text-cyan-400' : 'text-purple-400'}`}>
        {line.speaker}
      </h3>
      <p dir="auto" className="text-xl md:text-2xl font-medium leading-relaxed text-slate-100">
        "{line.text}"
      </p>
    </div>
  );
};

export default ScriptDisplay;