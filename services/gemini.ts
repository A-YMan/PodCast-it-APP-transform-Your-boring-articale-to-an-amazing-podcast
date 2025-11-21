import { GoogleGenAI, Type, Modality } from "@google/genai";
import { ScriptLine, Speaker } from "../types";

// Initialize the Gemini API client
// CRITICAL: Using process.env.API_KEY as mandated
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * Generates a podcast script from the provided article text or file.
 */
export const generatePodcastScript = async (
  input: string | { data: string, mimeType: string },
  language: string = 'English'
): Promise<ScriptLine[]> => {
  const instruction = `
    You are a professional podcast producer. Convert the provided content into a deep, engaging, and educational conversation between two hosts: 
    1. "Host": Energetic, curious, asks insightful questions, uses analogies, and relates concepts to everyday life.
    2. "Expert": Authoritative yet accessible, explains complex ideas with depth and nuance.
    
    LANGUAGE REQUIREMENT: The spoken conversation (the "text" field in the JSON) MUST be in ${language}. 
    If a specific dialect is requested (e.g., Moroccan Darija, Egyptian Masri), use authentic local vocabulary, idioms, and sentence structures typical of that dialect. Do not default to Modern Standard Arabic (MSA) unless specifically requested.
    However, keep the JSON keys ("speaker", "text", "emotion") and the speaker values ("Host", "Expert") in English.

    CONTENT GUIDELINES:
    1. **Go Deep**: Do not just skim the surface. Explain the *why* and *how* of the concepts.
    2. **Use Examples**: Illustrate every major point with a concrete example, case study, or analogy.
    3. **Quote & Cite**: If the text contains powerful quotes, specific principles, or key data, explicitly mention and unpack them in the dialogue.
    4. **Length**: Create a substantial conversation (approx 12-16 exchanges) to cover the material thoroughly.
    5. **Flow**: Make it sound like a real, dynamic conversation with natural back-and-forth, agreement, and "aha!" moments.
  `;

  let contents;

  if (typeof input === 'string') {
    // Text input
    contents = `${instruction}\n\nArticle Content:\n"${input.substring(0, 30000)}"`;
  } else {
    // Multimodal input (PDF)
    contents = {
      parts: [
        {
          inlineData: {
            mimeType: input.mimeType,
            data: input.data
          }
        },
        { text: instruction }
      ]
    };
  }

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: contents,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            speaker: { type: Type.STRING, enum: ["Host", "Expert"] },
            text: { type: Type.STRING, description: "The spoken dialogue in the requested language" },
            emotion: { type: Type.STRING, description: "Emotion of the speaker, e.g., excited, thoughtful" }
          },
          required: ["speaker", "text", "emotion"]
        }
      }
    }
  });

  const jsonText = response.text || "[]";
  try {
    return JSON.parse(jsonText) as ScriptLine[];
  } catch (e) {
    console.error("Failed to parse script JSON", e);
    return [];
  }
};

/**
 * Generates an avatar image for a podcast character.
 */
export const generateAvatar = async (characterDescription: string): Promise<string> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          { text: `A cool, stylized, 3D pixar-style avatar headshot of a ${characterDescription}. Solid vibrant background. High quality, friendly expression.` }
        ]
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1",
        }
      }
    });

    // Extract image
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    return "https://picsum.photos/400/400"; // Fallback
  } catch (error) {
    console.error("Avatar generation failed", error);
    return "https://picsum.photos/400/400";
  }
};

/**
 * Generates speech for a single line of text.
 */
export const generateSpeech = async (text: string, voiceName: string): Promise<ArrayBuffer | null> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: {
        parts: [{ text: text }]
      },
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceName }
          }
        }
      }
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
      // Decode base64 to ArrayBuffer
      const binaryString = atob(base64Audio);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      return bytes.buffer;
    }
    return null;
  } catch (error) {
    console.error("TTS generation failed", error);
    return null;
  }
};
