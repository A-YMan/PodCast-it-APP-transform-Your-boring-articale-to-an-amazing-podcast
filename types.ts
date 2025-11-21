export enum Speaker {
  HOST = 'Host',
  EXPERT = 'Expert'
}

export interface ScriptLine {
  speaker: Speaker;
  text: string;
  emotion: string;
}

export interface PodcastCharacter {
  name: string;
  role: Speaker;
  avatarUrl: string;
  voiceName: string;
  color: string;
}

export interface AudioSegment {
  lineIndex: number;
  audioBuffer: AudioBuffer;
}

export interface PodcastSession {
  id: string;
  title: string;
  date: number;
  language: string;
  script: ScriptLine[];
  characters: Record<Speaker, PodcastCharacter>;
  audioBuffers: AudioBuffer[]; // Kept in memory for this demo
}

export enum AppState {
  INPUT = 'INPUT',
  GENERATING_SCRIPT = 'GENERATING_SCRIPT',
  GENERATING_MEDIA = 'GENERATING_MEDIA',
  READY = 'READY',
  PLAYING = 'PLAYING',
  ERROR = 'ERROR'
}