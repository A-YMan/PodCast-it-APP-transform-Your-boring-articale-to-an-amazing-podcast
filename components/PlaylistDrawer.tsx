import React from 'react';
import { PodcastSession } from '../types';
import { Play, Trash2, X, Calendar } from 'lucide-react';

interface PlaylistDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  sessions: PodcastSession[];
  onLoadSession: (session: PodcastSession) => void;
  onDeleteSession: (id: string) => void;
}

const PlaylistDrawer: React.FC<PlaylistDrawerProps> = ({ 
  isOpen, 
  onClose, 
  sessions, 
  onLoadSession, 
  onDeleteSession 
}) => {
  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 transition-opacity"
          onClick={onClose}
        />
      )}

      {/* Drawer */}
      <div className={`fixed inset-y-0 right-0 w-full md:w-96 bg-slate-900 border-l border-slate-800 shadow-2xl transform transition-transform duration-300 ease-in-out z-50 ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="h-full flex flex-col">
          {/* Header */}
          <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <span className="text-purple-400">My</span> Playlist
            </h2>
            <button 
              onClick={onClose}
              className="text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {sessions.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-slate-500 text-center">
                <p>No saved podcasts yet.</p>
                <p className="text-sm mt-2">Generate a podcast and click "Save" to add it here.</p>
              </div>
            ) : (
              sessions.map((session) => (
                <div 
                  key={session.id}
                  className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 hover:border-purple-500/50 transition-all group"
                >
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="font-bold text-slate-100 line-clamp-1" title={session.title}>
                      {session.title}
                    </h3>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSession(session.id);
                      }}
                      className="text-slate-500 hover:text-red-400 transition-colors p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  
                  <div className="flex items-center gap-4 mb-4">
                    <div className="flex -space-x-2">
                      <img src={session.characters.Host.avatarUrl} className="w-8 h-8 rounded-full border-2 border-slate-800" alt="Host" />
                      <img src={session.characters.Expert.avatarUrl} className="w-8 h-8 rounded-full border-2 border-slate-800" alt="Expert" />
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(session.date).toLocaleDateString()}
                    </div>
                    <div className="text-xs px-2 py-0.5 rounded-full bg-slate-700 text-slate-300">
                      {session.language}
                    </div>
                  </div>

                  <button 
                    onClick={() => {
                      onLoadSession(session);
                      onClose();
                    }}
                    className="w-full bg-slate-700 hover:bg-purple-600 text-white py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
                  >
                    <Play className="w-3 h-3 fill-current" /> Play Now
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default PlaylistDrawer;