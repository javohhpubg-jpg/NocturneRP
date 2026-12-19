export const CHARACTER_TAGS = [
  'Male',
  'Female',
  'Romantic',
  'Dominant',
  'AI-assistant',
  'Affectionate',
  'Supporter',
  'Caring',
  'Introvert',
  'Ambivert',
  'Extrovert',
] as const;

export type CharacterTag = (typeof CHARACTER_TAGS)[number];

export const USER_PERSONA_TAGS = [
  'Male',
  'Female',
  'Dominant',
  'Introvert',
  'Extrovert',
  'Affectionate',
  'Supporter',
  'Caring',
  'Ambivert',
] as const;

export type UserPersonaTag = (typeof USER_PERSONA_TAGS)[number];

export const WORD_LIMITS = {
  bio: 50,
  firstGreeting: 300,
  personality: 5000,
  scenario: 3000,
  exampleDialogues: 4000,
  systemPrompt: 4000,
  userPersonality: 6000,
} as const;

export interface Character {
  id: string;
  ownerId: string;
  name: string;
  photo: string;
  bio: string;
  firstGreeting: string;
  personality: string;
  scenario: string;
  exampleDialogues: string;
  systemPrompt: string;
  tags: CharacterTag[];
  speakingStyle: string;
  tone: string;
  temperature: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserPersona {
  id: string;
  ownerId: string;
  name: string;
  photo: string;
  personality: string;
  tags: UserPersonaTag[];
  isActive: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatSession {
  id: string;
  ownerId: string;
  characterId: string;
  personaId: string;
  title: string;
  lastMessagePreview: string;
  messageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  chatId: string;
  role: 'user' | 'model';
  content: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export async function compressImageToDataUrl(file: File, maxSize = 220): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Rasmni o‘qib bo‘lmadi.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Rasm formati qo‘llab-quvvatlanmaydi.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas konteksti ochilmadi.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
