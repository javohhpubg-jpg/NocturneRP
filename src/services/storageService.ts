import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_USER_PERSONA, PRESET_CHARACTERS } from '../data/presets';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CHARACTER_TAGS,
  USER_PERSONA_TAGS,
  type Character,
  type CharacterTag,
  type ChatMessage,
  type ChatSession,
  type UserPersona,
  type UserPersonaTag,
} from '../types';

const LS_KEYS = {
  characters: 'nocturne_rp_characters_v1',
  personas: 'nocturne_rp_personas_v1',
  chats: 'nocturne_rp_chats_v1',
  messagesPrefix: 'nocturne_rp_messages_v1_',
};

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function clampString(val: string, maxLen: number): string {
  return (val ?? '').slice(0, maxLen);
}

function sanitizeCharacterPayload(char: Character, uid: string) {
  const validTags = (char.tags ?? []).filter((t): t is CharacterTag =>
    (CHARACTER_TAGS as readonly string[]).includes(t)
  );
  return {
    id: char.id,
    ownerId: uid,
    name: clampString(char.name.trim() || 'Character', 120),
    photo: clampString(char.photo || '', 120000),
    bio: clampString(char.bio || '', 2000),
    firstGreeting: clampString(char.firstGreeting || '', 12000),
    personality: clampString(char.personality || '', 160000),
    scenario: clampString(char.scenario || '', 100000),
    exampleDialogues: clampString(char.exampleDialogues || '', 130000),
    systemPrompt: clampString(char.systemPrompt || '', 130000),
    tags: validTags.slice(0, 11),
    speakingStyle: clampString(char.speakingStyle || '', 300),
    tone: clampString(char.tone || '', 300),
    temperature: Math.max(0, Math.min(2, Number(char.temperature) || 0.85)),
  };
}

function sanitizePersonaPayload(persona: UserPersona, uid: string) {
  const validTags = (persona.tags ?? []).filter((t): t is UserPersonaTag =>
    (USER_PERSONA_TAGS as readonly string[]).includes(t)
  );
  return {
    id: persona.id,
    ownerId: uid,
    name: clampString(persona.name.trim() || 'User', 120),
    photo: clampString(persona.photo || '', 120000),
    personality: clampString(persona.personality || '', 200000),
    tags: validTags.slice(0, 9),
    isActive: Boolean(persona.isActive),
  };
}

// ---------- Local Storage Fallback ----------

export function loadLocalCharacters(): Character[] {
  try {
    const raw = localStorage.getItem(LS_KEYS.characters);
    if (!raw) {
      localStorage.setItem(LS_KEYS.characters, JSON.stringify(PRESET_CHARACTERS));
      return PRESET_CHARACTERS;
    }
    const parsed = JSON.parse(raw) as Character[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : PRESET_CHARACTERS;
  } catch {
    return PRESET_CHARACTERS;
  }
}

export function saveLocalCharacters(chars: Character[]) {
  try {
    localStorage.setItem(LS_KEYS.characters, JSON.stringify(chars));
  } catch (e) {
    console.warn('localStorage saveLocalCharacters error:', e);
  }
}

export function loadLocalPersonas(): UserPersona[] {
  try {
    const raw = localStorage.getItem(LS_KEYS.personas);
    if (!raw) {
      const initial = [DEFAULT_USER_PERSONA];
      localStorage.setItem(LS_KEYS.personas, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as UserPersona[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [DEFAULT_USER_PERSONA];
  } catch {
    return [DEFAULT_USER_PERSONA];
  }
}

export function saveLocalPersonas(personas: UserPersona[]) {
  try {
    localStorage.setItem(LS_KEYS.personas, JSON.stringify(personas));
  } catch (e) {
    console.warn('localStorage saveLocalPersonas error:', e);
  }
}

export function loadLocalChats(): ChatSession[] {
  try {
    const raw = localStorage.getItem(LS_KEYS.chats);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatSession[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalChats(chats: ChatSession[]) {
  try {
    localStorage.setItem(LS_KEYS.chats, JSON.stringify(chats));
  } catch (e) {
    console.warn('localStorage saveLocalChats error:', e);
  }
}

export function loadLocalMessages(chatId: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(LS_KEYS.messagesPrefix + chatId);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalMessages(chatId: string, messages: ChatMessage[]) {
  try {
    localStorage.setItem(LS_KEYS.messagesPrefix + chatId, JSON.stringify(messages));
  } catch (e) {
    console.warn('localStorage saveLocalMessages error:', e);
  }
}

export function removeLocalMessages(chatId: string) {
  try {
    localStorage.removeItem(LS_KEYS.messagesPrefix + chatId);
  } catch {
    // ignore
  }
}

// ---------- Firestore Sync Layer ----------

export async function fetchCloudCharacters(uid: string): Promise<Character[]> {
  const colPath = 'characters';
  try {
    const q = query(
      collection(db, colPath),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id,
          ownerId: data.ownerId,
          name: data.name,
          photo: data.photo || '',
          bio: data.bio || '',
          firstGreeting: data.firstGreeting || '',
          personality: data.personality || '',
          scenario: data.scenario || '',
          exampleDialogues: data.exampleDialogues || '',
          systemPrompt: data.systemPrompt || '',
          tags: Array.isArray(data.tags) ? data.tags : [],
          speakingStyle: data.speakingStyle || '',
          tone: data.tone || '',
          temperature: typeof data.temperature === 'number' ? data.temperature : 0.85,
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        } as Character;
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function upsertCloudCharacter(
  uid: string,
  character: Character,
  isNew: boolean
): Promise<void> {
  const docPath = `characters/${character.id}`;
  const clean = sanitizeCharacterPayload(character, uid);
  try {
    if (isNew) {
      await setDoc(doc(db, 'characters', character.id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'characters', character.id), {
        name: clean.name,
        photo: clean.photo,
        bio: clean.bio,
        firstGreeting: clean.firstGreeting,
        personality: clean.personality,
        scenario: clean.scenario,
        exampleDialogues: clean.exampleDialogues,
        systemPrompt: clean.systemPrompt,
        tags: clean.tags,
        speakingStyle: clean.speakingStyle,
        tone: clean.tone,
        temperature: clean.temperature,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, docPath);
  }
}

export async function deleteCloudCharacter(characterId: string): Promise<void> {
  const docPath = `characters/${characterId}`;
  try {
    await deleteDoc(doc(db, 'characters', characterId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function fetchCloudPersonas(uid: string): Promise<UserPersona[]> {
  const colPath = 'userPersonas';
  try {
    const q = query(
      collection(db, colPath),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id,
          ownerId: data.ownerId,
          name: data.name,
          photo: data.photo || '',
          personality: data.personality || '',
          tags: Array.isArray(data.tags) ? data.tags : [],
          isActive: Boolean(data.isActive),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        } as UserPersona;
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function upsertCloudPersona(
  uid: string,
  persona: UserPersona,
  isNew: boolean
): Promise<void> {
  const docPath = `userPersonas/${persona.id}`;
  const clean = sanitizePersonaPayload(persona, uid);
  try {
    if (isNew) {
      await setDoc(doc(db, 'userPersonas', persona.id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'userPersonas', persona.id), {
        name: clean.name,
        photo: clean.photo,
        personality: clean.personality,
        tags: clean.tags,
        isActive: clean.isActive,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, docPath);
  }
}

export async function fetchCloudChats(uid: string): Promise<ChatSession[]> {
  const colPath = 'chats';
  try {
    const q = query(
      collection(db, colPath),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id,
          ownerId: data.ownerId,
          characterId: data.characterId,
          personaId: data.personaId || '',
          title: data.title,
          lastMessagePreview: data.lastMessagePreview || '',
          messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        } as ChatSession;
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function createCloudChat(uid: string, chat: ChatSession): Promise<void> {
  const docPath = `chats/${chat.id}`;
  try {
    await setDoc(doc(db, 'chats', chat.id), {
      id: chat.id,
      ownerId: uid,
      characterId: chat.characterId,
      personaId: clampString(chat.personaId || '', 128),
      title: clampString(chat.title.trim() || 'Yangi suhbat', 160),
      lastMessagePreview: clampString(chat.lastMessagePreview || '', 400),
      messageCount: Math.max(0, Math.floor(chat.messageCount)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function updateCloudChat(
  chatId: string,
  updates: {
    personaId?: string;
    title?: string;
    lastMessagePreview?: string;
    messageCount?: number;
  }
): Promise<void> {
  const docPath = `chats/${chatId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.personaId !== undefined) payload.personaId = clampString(updates.personaId, 128);
    if (updates.title !== undefined) payload.title = clampString(updates.title.trim() || 'Suhbat', 160);
    if (updates.lastMessagePreview !== undefined) {
      payload.lastMessagePreview = clampString(updates.lastMessagePreview, 400);
    }
    if (updates.messageCount !== undefined) {
      payload.messageCount = Math.max(0, Math.floor(updates.messageCount));
    }
    await updateDoc(doc(db, 'chats', chatId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteCloudChat(uid: string, chatId: string): Promise<void> {
  const docPath = `chats/${chatId}`;
  try {
    const msgsQuery = query(
      collection(db, `chats/${chatId}/messages`),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(msgsQuery);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'chats', chatId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}

export async function fetchCloudMessages(uid: string, chatId: string): Promise<ChatMessage[]> {
  const colPath = `chats/${chatId}/messages`;
  try {
    const q = query(
      collection(db, colPath),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id,
          ownerId: data.ownerId,
          chatId: data.chatId,
          role: data.role === 'model' ? 'model' : 'user',
          content: data.content,
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        } as ChatMessage;
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function createCloudMessage(uid: string, msg: ChatMessage): Promise<void> {
  const docPath = `chats/${msg.chatId}/messages/${msg.id}`;
  try {
    await setDoc(doc(db, `chats/${msg.chatId}/messages`, msg.id), {
      id: msg.id,
      ownerId: uid,
      chatId: msg.chatId,
      role: msg.role,
      content: clampString(msg.content.trim() || '...', 100000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, docPath);
  }
}

export async function updateCloudMessage(
  chatId: string,
  messageId: string,
  content: string
): Promise<void> {
  const docPath = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, `chats/${chatId}/messages`, messageId), {
      content: clampString(content.trim() || '...', 100000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteCloudMessage(chatId: string, messageId: string): Promise<void> {
  const docPath = `chats/${chatId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, `chats/${chatId}/messages`, messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
