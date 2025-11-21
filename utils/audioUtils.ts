/**
 * Decodes a raw PCM ArrayBuffer into an AudioBuffer.
 * The Gemini TTS API returns raw PCM data (no headers), which standard
 * AudioContext.decodeAudioData cannot parse. We must manually convert
 * the 16-bit integer PCM samples into Float32 samples for the Web Audio API.
 */
export const decodeAudioData = async (
  arrayBuffer: ArrayBuffer,
  audioContext: AudioContext,
  sampleRate: number = 24000, // Default for Gemini Flash Audio / TTS
  numChannels: number = 1     // Default for Gemini TTS
): Promise<AudioBuffer> => {
  // 1. Create a 16-bit view of the raw binary data
  // Note: This assumes the system is little-endian, which matches Gemini's output
  // and the vast majority of client devices.
  const dataInt16 = new Int16Array(arrayBuffer);
  
  // 2. Calculate total number of samples (frames)
  const frameCount = dataInt16.length / numChannels;
  
  // 3. Create an empty AudioBuffer with the target sample rate
  const buffer = audioContext.createBuffer(numChannels, frameCount, sampleRate);

  // 4. Fill each channel with converted float data
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    // Loop through frames
    for (let i = 0; i < frameCount; i++) {
      // Convert PCM16 (-32768 to 32767) to Float32 (-1.0 to 1.0)
      // Access data using interleaved index: i * numChannels + channel
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }

  return buffer;
};