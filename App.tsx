import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Play, Pause, RefreshCw, FileText, Mic2, Upload, X, FileType, Globe, Library, Save, Video, Download } from 'lucide-react';
import { generatePodcastScript, generateAvatar, generateSpeech } from './services/gemini';
import { decodeAudioData } from './utils/audioUtils';
import { AppState, PodcastCharacter, ScriptLine, Speaker, PodcastSession } from './types';
import Character from './components/Character';
import ScriptDisplay from './components/ScriptDisplay';
import Loader from './components/Loader';
import PlaylistDrawer from './components/PlaylistDrawer';

const HOST_VOICE = 'Puck'; // Male sounding
const EXPERT_VOICE = 'Kore'; // Female sounding

const DEFAULT_CHARACTERS: Record<Speaker, PodcastCharacter> = {
  [Speaker.HOST]: {
    name: 'Alex',
    role: Speaker.HOST,
    avatarUrl: '',
    voiceName: HOST_VOICE,
    color: '#22d3ee' // cyan
  },
  [Speaker.EXPERT]: {
    name: 'Sam',
    role: Speaker.EXPERT,
    avatarUrl: '',
    voiceName: EXPERT_VOICE,
    color: '#c084fc' // purple
  }
};

interface SelectedFile {
  name: string;
  data: string; // Base64
  mimeType: string;
}

function App() {
  const [article, setArticle] = useState('');
  const [selectedFile, setSelectedFile] = useState<SelectedFile | null>(null);
  const [language, setLanguage] = useState('English');
  
  const [appState, setAppState] = useState<AppState>(AppState.INPUT);
  const [script, setScript] = useState<ScriptLine[]>([]);
  const [characters, setCharacters] = useState<Record<Speaker, PodcastCharacter>>(DEFAULT_CHARACTERS);
  const [audioBuffers, setAudioBuffers] = useState<AudioBuffer[]>([]);
  const [currentLineIndex, setCurrentLineIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  
  // Playlist State
  const [playlist, setPlaylist] = useState<PodcastSession[]>([]);
  const [isPlaylistOpen, setIsPlaylistOpen] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  // Video Recording State
  const [isRecording, setIsRecording] = useState(false);
  
  // Audio Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopAudio();
      if (audioContextRef.current?.state !== 'closed') {
        audioContextRef.current?.close();
      }
    };
  }, []);

  const stopAudio = () => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
      } catch (e) {
        // ignore if already stopped
      }
      sourceNodeRef.current = null;
    }
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsPlaying(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type === 'application/pdf') {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        // Remove Data URL prefix to get raw base64
        const base64 = result.split(',')[1];
        setSelectedFile({
          name: file.name,
          data: base64,
          mimeType: file.type
        });
        setArticle(''); // Clear text input when file is selected
      };
      reader.readAsDataURL(file);
    }
  };

  const clearFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleGenerate = async () => {
    if (!article.trim() && !selectedFile) return;

    try {
      setAppState(AppState.GENERATING_SCRIPT);
      setLoadingMessage(selectedFile ? 'Reading PDF document...' : 'Analyzing your article...');
      setCurrentSessionId(null); // New session
      
      // 1. Generate Script (Text or File)
      const input = selectedFile 
        ? { data: selectedFile.data, mimeType: selectedFile.mimeType }
        : article;

      const generatedScript = await generatePodcastScript(input, language);
      if (!generatedScript || generatedScript.length === 0) {
        throw new Error("Failed to generate script.");
      }
      setScript(generatedScript);

      // 2. Generate Avatars
      setAppState(AppState.GENERATING_MEDIA);
      setLoadingMessage('Casting AI actors...');
      
      const [hostAvatar, expertAvatar] = await Promise.all([
        generateAvatar("Friendly male podcast host, energetic, wearing headphones, neon studio lighting"),
        generateAvatar("Professional female scientist or expert, glasses, smart casual, bright studio background")
      ]);

      const newCharacters = {
        [Speaker.HOST]: { ...DEFAULT_CHARACTERS[Speaker.HOST], avatarUrl: hostAvatar },
        [Speaker.EXPERT]: { ...DEFAULT_CHARACTERS[Speaker.EXPERT], avatarUrl: expertAvatar }
      };
      setCharacters(newCharacters);

      // 3. Generate Audio for each line
      setLoadingMessage('Recording podcast audio...');
      
      // Initialize Audio Context here if needed
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = ctx;

      const buffers: AudioBuffer[] = [];
      
      // Generate audio sequentially
      for (let i = 0; i < generatedScript.length; i++) {
        const line = generatedScript[i];
        const voice = line.speaker === Speaker.HOST ? HOST_VOICE : EXPERT_VOICE;
        
        setLoadingMessage(`Recording line ${i + 1} of ${generatedScript.length}...`);
        const audioData = await generateSpeech(line.text, voice);
        
        if (audioData) {
          const buffer = await decodeAudioData(audioData, ctx);
          buffers.push(buffer);
        } else {
          // Fallback silent buffer
          const empty = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
          buffers.push(empty);
        }
      }

      setAudioBuffers(buffers);
      setAppState(AppState.READY);

    } catch (error) {
      console.error(error);
      setAppState(AppState.ERROR);
    }
  };

  const playLine = (index: number) => {
    if (index >= audioBuffers.length) {
      setIsPlaying(false);
      setCurrentLineIndex(-1);
      if (isRecording && recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
        setIsRecording(false);
      }
      return;
    }

    const ctx = audioContextRef.current;
    if (!ctx) return;

    setCurrentLineIndex(index);
    
    const source = ctx.createBufferSource();
    source.buffer = audioBuffers[index];
    source.connect(ctx.destination);
    
    sourceNodeRef.current = source;
    source.start(0);

    // Schedule next line
    const duration = source.buffer!.duration * 1000; // ms
    // Add small pause between speakers
    const pause = 500; 

    timerRef.current = window.setTimeout(() => {
      playLine(index + 1);
    }, duration + pause);
  };

  const handlePlay = async () => {
    if (appState !== AppState.READY && appState !== AppState.PLAYING) return;

    const ctx = audioContextRef.current;
    if (ctx?.state === 'suspended') {
      await ctx.resume();
    }

    if (isPlaying) {
      stopAudio();
      if (isRecording && recorderRef.current) {
        recorderRef.current.stop();
        setIsRecording(false);
      }
    } else {
      setIsPlaying(true);
      playLine(currentLineIndex === -1 ? 0 : currentLineIndex);
    }
  };

  const handleReset = () => {
    stopAudio();
    setAppState(AppState.INPUT);
    setArticle('');
    clearFile();
    setScript([]);
    setAudioBuffers([]);
    setCurrentLineIndex(-1);
    setCurrentSessionId(null);
  };

  // --- Playlist Logic ---

  const handleSaveToPlaylist = () => {
    if (currentSessionId) return; // Already saved
    
    const newSession: PodcastSession = {
      id: Date.now().toString(),
      title: selectedFile ? selectedFile.name : (article.substring(0, 30) + "..."),
      date: Date.now(),
      language,
      script,
      characters,
      audioBuffers // In a real app, we wouldn't store buffers in state like this long-term
    };

    setPlaylist(prev => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
    alert("Podcast saved to your playlist!");
  };

  const handleDeleteSession = (id: string) => {
    setPlaylist(prev => prev.filter(s => s.id !== id));
    if (currentSessionId === id) {
      setCurrentSessionId(null);
    }
  };

  const handleLoadSession = (session: PodcastSession) => {
    stopAudio();
    setScript(session.script);
    setCharacters(session.characters);
    setAudioBuffers(session.audioBuffers);
    setLanguage(session.language);
    setCurrentSessionId(session.id);
    setCurrentLineIndex(-1);
    setAppState(AppState.READY);
    
    // Re-init audio context if needed
    if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  };

  // --- Video Recording Logic ---

  const handleRecordVideo = async () => {
    if (!confirm("To download this video, we need to record your screen while it plays.\n\n1. Select 'Entire Screen' or 'This Tab'.\n2. Make sure 'Share Audio' is checked (IMPORTANT).\n3. Click Share.")) return;

    try {
      // 1. Get Display Media (Video + Audio)
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'browser', frameRate: 30 },
        audio: true
      });

      // 2. Start Recorder
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm; codecs=vp9' });
      recorderRef.current = recorder;

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        // Stop tracks
        stream.getTracks().forEach(track => track.stop());
        
        // Download
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `podgenie-recording-${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        setIsRecording(false);
      };

      recorder.start();
      setIsRecording(true);

      // 3. Start Playback from beginning
      if (audioContextRef.current?.state === 'suspended') {
        await audioContextRef.current.resume();
      }
      stopAudio();
      setIsPlaying(true);
      playLine(0);

    } catch (err) {
      console.error("Error recording:", err);
      alert("Could not start recording. Please ensuring you grant screen recording permissions.");
      setIsRecording(false);
    }
  };

  // --- Render Views ---

  if (appState === AppState.GENERATING_SCRIPT || appState === AppState.GENERATING_MEDIA) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader message={loadingMessage} subMessage={`Generating in ${language}...`} />
      </div>
    );
  }

  if (appState === AppState.ERROR) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white p-8">
        <div className="bg-red-500/10 border border-red-500/50 rounded-xl p-8 max-w-md text-center">
          <h2 className="text-2xl font-bold mb-4">Oops! Something went wrong.</h2>
          <p className="mb-6 text-slate-300">We couldn't generate the podcast. This might be due to high traffic or an API issue.</p>
          <button 
            onClick={handleReset}
            className="bg-red-600 hover:bg-red-700 text-white px-6 py-2 rounded-lg font-semibold transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (appState === AppState.READY || appState === AppState.PLAYING) {
    const currentLine = currentLineIndex >= 0 ? script[currentLineIndex] : null;
    const currentSpeaker = currentLine ? currentLine.speaker : null;

    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col">
        {/* Navbar */}
        <div className="border-b border-slate-800 p-4 flex justify-between items-center bg-slate-900/50 backdrop-blur sticky top-0 z-50">
          <div className="flex items-center gap-2 cursor-pointer" onClick={handleReset}>
            <Mic2 className="text-cyan-400" />
            <span className="font-bold text-xl tracking-tight">PodGenie</span>
          </div>
          
          <div className="flex items-center gap-2">
             <button 
               onClick={() => setIsPlaylistOpen(true)}
               className="text-sm font-medium text-slate-300 hover:text-white flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors"
             >
               <Library className="w-4 h-4" />
               <span className="hidden md:inline">Library</span>
               {playlist.length > 0 && (
                 <span className="bg-purple-600 text-xs rounded-full w-5 h-5 flex items-center justify-center">
                   {playlist.length}
                 </span>
               )}
             </button>
             
             <div className="h-6 w-px bg-slate-800 mx-2"></div>

             <button 
              onClick={handleReset}
              className="text-xs font-medium text-slate-400 hover:text-white flex items-center gap-1 px-2"
            >
              <RefreshCw className="w-3 h-3" /> New
            </button>
          </div>
        </div>

        <PlaylistDrawer 
          isOpen={isPlaylistOpen}
          onClose={() => setIsPlaylistOpen(false)}
          sessions={playlist}
          onLoadSession={handleLoadSession}
          onDeleteSession={handleDeleteSession}
        />

        {/* Main Stage */}
        <div className="flex-1 flex flex-col items-center justify-center relative overflow-hidden p-4">
          {/* Background Effects */}
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/20 rounded-full blur-[100px]"></div>
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/20 rounded-full blur-[100px]"></div>

          {/* Characters Container */}
          <div className="relative z-10 w-full max-w-5xl grid grid-cols-2 gap-8 md:gap-24 mb-8 items-center mt-4">
            <div className="flex justify-center">
              <Character 
                character={characters[Speaker.HOST]} 
                isActive={currentSpeaker === Speaker.HOST && isPlaying} 
                align="left"
              />
            </div>
            <div className="flex justify-center">
              <Character 
                character={characters[Speaker.EXPERT]} 
                isActive={currentSpeaker === Speaker.EXPERT && isPlaying} 
                align="right"
              />
            </div>
          </div>

          {/* Subtitles / Script */}
          <div className="relative z-20 w-full px-4 mb-8">
             <ScriptDisplay line={currentLine} />
          </div>

          {/* Controls */}
          <div className="relative z-30 flex flex-col items-center gap-6 w-full max-w-md mx-auto pb-8">
            
            {/* Main Play Button */}
            <button 
              onClick={handlePlay}
              disabled={isRecording}
              className={`
                flex items-center justify-center gap-3 px-12 py-4 rounded-full font-bold text-lg shadow-2xl transition-all duration-300 hover:scale-105
                ${isPlaying 
                  ? 'bg-slate-800 text-white border border-slate-600 hover:bg-slate-700' 
                  : 'bg-gradient-to-r from-cyan-500 to-purple-600 text-white hover:shadow-cyan-500/25'
                }
                ${isRecording ? 'opacity-50 cursor-not-allowed' : ''}
              `}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-6 h-6 fill-current" /> Pause
                </>
              ) : (
                <>
                  <Play className="w-6 h-6 fill-current" /> {currentLineIndex === -1 ? 'Start Episode' : 'Resume'}
                </>
              )}
            </button>

            {/* Secondary Actions */}
            <div className="flex items-center gap-4">
              <button 
                onClick={handleSaveToPlaylist}
                disabled={!!currentSessionId}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-slate-800/50 border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-default"
              >
                 {currentSessionId ? <Save className="w-4 h-4 text-green-500" /> : <Save className="w-4 h-4" />}
                 {currentSessionId ? 'Saved' : 'Save to Playlist'}
              </button>

              <button 
                onClick={handleRecordVideo}
                disabled={isRecording}
                className={`
                  flex items-center gap-2 px-4 py-2 rounded-full border transition-colors text-sm font-medium
                  ${isRecording 
                    ? 'bg-red-500/20 border-red-500 text-red-400 animate-pulse' 
                    : 'bg-slate-800/50 border-slate-700 hover:bg-slate-800 text-slate-300'
                  }
                `}
              >
                 {isRecording ? <Video className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                 {isRecording ? 'Recording...' : 'Download Video'}
              </button>
            </div>
            
            {isRecording && (
               <p className="text-xs text-red-400 animate-pulse">
                 🔴 Recording screen. Do not switch tabs.
               </p>
            )}

          </div>
        </div>
      </div>
    );
  }

  // INPUT STATE
  return (
    <div className="min-h-screen bg-slate-950 text-white relative overflow-hidden">
      {/* Hidden File Input */}
      <input 
        type="file" 
        ref={fileInputRef}
        accept="application/pdf"
        className="hidden"
        onChange={handleFileSelect}
      />

      {/* Navbar (Input State) */}
      <div className="absolute top-0 w-full p-6 flex justify-between items-center z-50">
        <div className="flex items-center gap-2">
          <Mic2 className="text-cyan-400" />
          <span className="font-bold text-xl tracking-tight">PodGenie</span>
        </div>
        <button 
           onClick={() => setIsPlaylistOpen(true)}
           className="text-sm font-medium text-slate-300 hover:text-white flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900/50 backdrop-blur border border-slate-800 hover:bg-slate-800 transition-colors"
         >
           <Library className="w-4 h-4" />
           Library
         </button>
      </div>

      <PlaylistDrawer 
          isOpen={isPlaylistOpen}
          onClose={() => setIsPlaylistOpen(false)}
          sessions={playlist}
          onLoadSession={handleLoadSession}
          onDeleteSession={handleDeleteSession}
        />

      {/* Decoration */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute -top-[20%] -left-[10%] w-[50%] h-[50%] bg-purple-600/20 rounded-full blur-[120px]"></div>
        <div className="absolute top-[40%] -right-[10%] w-[40%] h-[60%] bg-cyan-600/20 rounded-full blur-[120px]"></div>
      </div>

      <div className="relative z-10 max-w-4xl mx-auto px-6 py-20 flex flex-col min-h-screen justify-center">
        <div className="text-center mb-12 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/50 border border-slate-700 text-cyan-400 text-sm font-medium mb-4">
            <Sparkles className="w-4 h-4" />
            <span>Powered by Gemini 2.5</span>
          </div>
          <h1 className="text-5xl md:text-7xl font-black tracking-tight bg-clip-text text-transparent bg-gradient-to-b from-white to-slate-400">
            Turn content into a<br />
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-purple-500">Video Podcast</span>
          </h1>
          <p className="text-lg text-slate-400 max-w-2xl mx-auto">
            Paste an article or upload a PDF. We'll create a script, generate AI avatars, and voice a complete conversation for you.
          </p>
        </div>

        <div className="bg-slate-900/50 backdrop-blur-xl border border-slate-700 rounded-3xl shadow-2xl relative overflow-hidden">
          
          {/* Toolbar */}
          <div className="flex items-center justify-between px-6 py-3 border-b border-slate-800 bg-slate-900/30">
            <div className="flex items-center gap-3">
               <div className="flex items-center gap-2 text-slate-400 bg-slate-800/50 rounded-full px-3 py-1 border border-slate-700/50">
                 <Globe className="w-3 h-3" />
                 <span className="text-xs font-bold tracking-wider uppercase">Language:</span>
               </div>
               <select 
                 value={language}
                 onChange={(e) => setLanguage(e.target.value)}
                 className="bg-transparent text-sm font-medium text-slate-200 focus:outline-none cursor-pointer hover:text-cyan-400 transition-colors"
               >
                 <option value="English" className="bg-slate-900">English</option>
                 <option value="Arabic (Modern Standard)" className="bg-slate-900">Arabic (Standard)</option>
                 <option value="Moroccan Arabic (Darija)" className="bg-slate-900">Arabic (Moroccan Dialect)</option>
                 <option value="Egyptian Arabic (Masri)" className="bg-slate-900">Arabic (Egyptian Dialect)</option>
                 <option value="Spanish" className="bg-slate-900">Spanish</option>
                 <option value="French" className="bg-slate-900">French</option>
                 <option value="German" className="bg-slate-900">German</option>
               </select>
            </div>
          </div>

          <div className="relative p-2">
            {selectedFile ? (
              <div className="w-full h-64 flex flex-col items-center justify-center p-6 bg-slate-800/30 rounded-2xl border-2 border-dashed border-slate-600">
                <FileType className="w-16 h-16 text-red-400 mb-4" />
                <h3 className="text-xl font-bold text-white mb-1">{selectedFile.name}</h3>
                <p className="text-slate-400 text-sm mb-6">PDF Document Ready</p>
                <button 
                  onClick={clearFile}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm font-medium transition-colors"
                >
                  <X className="w-4 h-4" /> Remove File
                </button>
              </div>
            ) : (
              <>
                <textarea
                  value={article}
                  onChange={(e) => setArticle(e.target.value)}
                  placeholder="Paste your article content here..."
                  className="w-full h-64 bg-transparent text-lg p-6 text-slate-200 placeholder:text-slate-600 focus:outline-none resize-none rounded-2xl"
                />
                {/* Upload Button Overlay */}
                <div className="absolute top-4 right-4">
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-lg text-sm font-medium transition-all border border-slate-700"
                    title="Upload PDF"
                  >
                    <Upload className="w-4 h-4" />
                    <span className="hidden sm:inline">Upload PDF</span>
                  </button>
                </div>
              </>
            )}

            <div className="absolute bottom-4 right-4">
              <button 
                onClick={handleGenerate}
                disabled={!article.trim() && !selectedFile}
                className="bg-white text-slate-900 hover:bg-cyan-50 disabled:opacity-50 disabled:cursor-not-allowed px-6 py-3 rounded-xl font-bold flex items-center gap-2 transition-all hover:scale-105 active:scale-95"
              >
                <Sparkles className="w-5 h-5 text-purple-600" />
                Generate Podcast
              </button>
            </div>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 text-slate-400 text-sm">
          <div className="flex flex-col items-center text-center gap-2">
            <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-cyan-400">
              <FileText className="w-5 h-5" />
            </div>
            <p>Analyzes PDFs or complex text articles</p>
          </div>
          <div className="flex flex-col items-center text-center gap-2">
            <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-purple-400">
              <Mic2 className="w-5 h-5" />
            </div>
            <p>Generates natural, multi-speaker dialogue</p>
          </div>
          <div className="flex flex-col items-center text-center gap-2">
            <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-pink-400">
              <Play className="w-5 h-5 fill-current" />
            </div>
            <p>Watch avatars animate as they speak</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
