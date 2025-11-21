import React from 'react';
import { PodcastCharacter } from '../types';

interface CharacterProps {
  character: PodcastCharacter;
  isActive: boolean;
  align: 'left' | 'right';
}

const Character: React.FC<CharacterProps> = ({ character, isActive, align }) => {
  return (
    <div className={`flex flex-col items-center transition-all duration-500 ${isActive ? 'scale-110 z-10' : 'scale-90 opacity-60 blur-[1px]'}`}>
      <div className={`relative p-1 rounded-full transition-all duration-300 ${isActive ? `ring-4 ring-offset-4 ring-offset-slate-900 ring-[${character.color}] shadow-[0_0_40px_rgba(255,255,255,0.3)]` : ''}`}>
        <div className={`w-32 h-32 md:w-48 md:h-48 rounded-full overflow-hidden border-4 border-slate-800 bg-slate-800 relative`}>
           {/* Avatar Image */}
           <img 
             src={character.avatarUrl} 
             alt={character.name}
             className="w-full h-full object-cover" 
           />
           
           {/* Talking Overlay Animation - Only when active */}
           {isActive && (
             <div className="absolute bottom-0 left-0 right-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent flex items-end justify-center pb-4 gap-1">
               <div className="w-1 h-3 bg-white rounded-full animate-[bounce_0.8s_infinite]"></div>
               <div className="w-1 h-5 bg-white rounded-full animate-[bounce_0.8s_0.1s_infinite]"></div>
               <div className="w-1 h-4 bg-white rounded-full animate-[bounce_0.8s_0.2s_infinite]"></div>
             </div>
           )}
        </div>
        
        {/* Name Badge */}
        <div className={`absolute -bottom-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full text-sm font-bold shadow-lg whitespace-nowrap
          ${isActive ? 'bg-white text-slate-900' : 'bg-slate-800 text-slate-400'}
        `}>
          {character.name}
        </div>
      </div>
    </div>
  );
};

export default Character;
