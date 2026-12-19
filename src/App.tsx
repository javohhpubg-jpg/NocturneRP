import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  PenLine,
  Plus,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from './components/Avatar';
import { CharacterEditor } from './components/CharacterEditor';
import { ChatView } from './components/ChatView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { UserPersonaEditor } from './components/UserPersonaEditor';
import { DEFAULT_USER_PERSONA, PRESET_CHARACTERS } from './data/presets';
import { auth, googleProvider } from './firebase';
import {
  createCloudChat,
  createCloudMessage,
  deleteCloudCharacter,
  deleteCloudChat,
  deleteCloudMessage,
  fetchCloudCharacters,
  fetchCloudChats,
  fetchCloudMessages,
  fetchCloudPersonas,
  loadLocalCharacters,
  loadLocalChats,
  loadLocalMessages,
  loadLocalPersonas,
  removeLocalMessages,
  saveLocalCharacters,
  saveLocalChats,
  saveLocalMessages,
  saveLocalPersonas,
  updateCloudChat,
  updateCloudMessage,
  upsertCloudCharacter,
  upsertCloudPersona,
} from './services/storageService';
import {
  countWords,
  makeSafeId,
  type Character,
  type ChatMessage,
  type ChatSession,
  type UserPersona,
} from './types';

type ActiveView = 'home' | 'chat' | 'character-editor' | 'user-persona';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);

  const [characters, setCharacters] = useState<Character[]>(() => loadLocalCharacters());
  const [personas, setPersonas] = useState<UserPersona[]>(() => loadLocalPersonas());
  const [chats, setChats] = useState<ChatSession[]>(() => loadLocalChats());
  const [messagesByChat, setMessagesByChat] = useState<Record<string, ChatMessage[]>>({});

  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [editingCharacter, setEditingCharacter] = useState<Character | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const ownerId = user?.uid ?? 'local';

  const activePersona = useMemo<UserPersona>(() => {
    return personas.find((p) => p.isActive) ?? personas[0] ?? DEFAULT_USER_PERSONA;
  }, [personas]);

  const activeChat = useMemo<ChatSession | null>(() => {
    if (!activeChatId) return null;
    return chats.find((c) => c.id === activeChatId) ?? null;
  }, [chats, activeChatId]);

  const activeCharacter = useMemo<Character | null>(() => {
    if (!activeChat) return null;
    return characters.find((c) => c.id === activeChat.characterId) ?? null;
  }, [characters, activeChat]);

  const activeMessages = useMemo<ChatMessage[]>(() => {
    if (!activeChatId) return [];
    return messagesByChat[activeChatId] ?? [];
  }, [messagesByChat, activeChatId]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load cloud data once signed in (and seed starter presets on first login if cloud is empty)
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setCharacters(loadLocalCharacters());
      setPersonas(loadLocalPersonas());
      setChats(loadLocalChats());
      return;
    }

    let cancelled = false;
    const syncFromCloud = async () => {
      setLoadingCloud(true);
      try {
        const [cloudChars, cloudPersonas, cloudChats] = await Promise.all([
          fetchCloudCharacters(user.uid),
          fetchCloudPersonas(user.uid),
          fetchCloudChats(user.uid),
        ]);
        if (cancelled) return;

        let finalChars = cloudChars;
        if (finalChars.length === 0) {
          const seededChars: Character[] = [];
          for (const preset of PRESET_CHARACTERS) {
            const owned: Character = {
              ...preset,
              id: makeSafeId('char'),
              ownerId: user.uid,
              createdAtMs: Date.now(),
              updatedAtMs: Date.now(),
            };
            await upsertCloudCharacter(user.uid, owned, true);
            seededChars.push(owned);
          }
          finalChars = seededChars;
        }

        let finalPersonas = cloudPersonas;
        if (finalPersonas.length === 0) {
          const ownedPersona: UserPersona = {
            ...DEFAULT_USER_PERSONA,
            id: makeSafeId('persona'),
            ownerId: user.uid,
            name: user.displayName?.trim() || DEFAULT_USER_PERSONA.name,
            isActive: true,
            createdAtMs: Date.now(),
            updatedAtMs: Date.now(),
          };
          await upsertCloudPersona(user.uid, ownedPersona, true);
          finalPersonas = [ownedPersona];
        }

        if (cancelled) return;
        setCharacters(finalChars);
        setPersonas(finalPersonas);
        setChats(cloudChats);
      } catch (err) {
        console.error('Cloud sync failed:', err);
      } finally {
        if (!cancelled) setLoadingCloud(false);
      }
    };

    void syncFromCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Load messages when activeChatId changes
  useEffect(() => {
    if (!activeChatId) return;
    if (messagesByChat[activeChatId]) return;

    if (!user) {
      const localMsgs = loadLocalMessages(activeChatId);
      setMessagesByChat((prev) => ({ ...prev, [activeChatId]: localMsgs }));
      return;
    }

    let cancelled = false;
    void fetchCloudMessages(user.uid, activeChatId).then((cloudMsgs) => {
      if (!cancelled) {
        setMessagesByChat((prev) => ({ ...prev, [activeChatId]: cloudMsgs }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeChatId, user, messagesByChat]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google orqali kirishda xatolik.');
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    await signOut(auth);
    setActiveChatId(null);
    setActiveView('home');
    setMessagesByChat({});
  };

  // Start or open a roleplay chat with a Character
  const startChatWithCharacter = useCallback(
    async (char: Character) => {
      setChatError(null);
      const now = Date.now();
      const chatId = makeSafeId('chat');
      const greetingText = char.firstGreeting?.trim() || `*${char.name} sizga jilmayib qaradi.*`;

      const newChat: ChatSession = {
        id: chatId,
        ownerId,
        characterId: char.id,
        personaId: activePersona.id,
        title: `${char.name} bilan suhbat`,
        lastMessagePreview: greetingText.slice(0, 120),
        messageCount: 1,
        createdAtMs: now,
        updatedAtMs: now,
      };

      const firstMsg: ChatMessage = {
        id: makeSafeId('msg'),
        ownerId,
        chatId,
        role: 'model',
        content: greetingText,
        createdAtMs: now,
        updatedAtMs: now,
      };

      setChats((prev) => {
        const next = [newChat, ...prev];
        if (!user) saveLocalChats(next);
        return next;
      });
      setMessagesByChat((prev) => {
        const next = [firstMsg];
        if (!user) saveLocalMessages(chatId, next);
        return { ...prev, [chatId]: next };
      });
      setActiveChatId(chatId);
      setActiveView('chat');
      setSidebarOpen(false);

      if (user) {
        void Promise.all([
          createCloudChat(user.uid, newChat),
          createCloudMessage(user.uid, firstMsg),
        ]).catch((err) => console.error('Cloud chat init error:', err));
      }
    },
    [ownerId, activePersona.id, user]
  );

  const openExistingChat = (chat: ChatSession) => {
    setChatError(null);
    setActiveChatId(chat.id);
    setActiveView('chat');
    setSidebarOpen(false);
  };

  const handleDeleteChat = async (chatId: string) => {
    setChats((prev) => {
      const next = prev.filter((c) => c.id !== chatId);
      if (!user) saveLocalChats(next);
      return next;
    });
    if (!user) {
      removeLocalMessages(chatId);
    } else {
      await deleteCloudChat(user.uid, chatId);
    }
    if (activeChatId === chatId) {
      setActiveChatId(null);
      setActiveView('home');
    }
  };

  const handleSaveCharacter = async (char: Character, isNew: boolean) => {
    if (user) {
      await upsertCloudCharacter(user.uid, char, isNew);
    }
    setCharacters((prev) => {
      const next = isNew
        ? [char, ...prev]
        : prev.map((c) => (c.id === char.id ? char : c));
      if (!user) saveLocalCharacters(next);
      return next;
    });
    setEditingCharacter(null);
    if (isNew) {
      await startChatWithCharacter(char);
    } else {
      setActiveView(activeChatId ? 'chat' : 'home');
    }
  };

  const handleDeleteCharacter = async (characterId: string) => {
    if (user) {
      await deleteCloudCharacter(characterId);
    }
    setCharacters((prev) => {
      const next = prev.filter((c) => c.id !== characterId);
      if (!user) saveLocalCharacters(next);
      return next;
    });
    if (activeCharacter?.id === characterId) {
      setActiveChatId(null);
      setActiveView('home');
    } else {
      setActiveView('home');
    }
  };

  const handleSavePersona = async (persona: UserPersona, isNew: boolean) => {
    const updatedList = isNew
      ? [persona, ...personas.map((p) => ({ ...p, isActive: false }))]
      : personas.map((p) =>
          p.id === persona.id ? { ...persona, isActive: true } : { ...p, isActive: false }
        );

    if (user) {
      await upsertCloudPersona(user.uid, persona, isNew);
      for (const other of updatedList) {
        if (other.id !== persona.id && !other.isActive) {
          await upsertCloudPersona(user.uid, other, false);
        }
      }
    }

    setPersonas(updatedList);
    if (!user) saveLocalPersonas(updatedList);
  };

  const handleSelectActivePersona = async (personaId: string) => {
    const updatedList = personas.map((p) => ({
      ...p,
      isActive: p.id === personaId,
      updatedAtMs: p.id === personaId ? Date.now() : p.updatedAtMs,
    }));
    setPersonas(updatedList);
    if (!user) {
      saveLocalPersonas(updatedList);
    } else {
      for (const p of updatedList) {
        await upsertCloudPersona(user.uid, p, false);
      }
    }
  };

  // Stream response from server-side Gemini Interactions API with safe SSE buffering and auto-continuation
  const streamAssistantReply = async (
    chat: ChatSession,
    character: Character,
    historyBeforeNew: ChatMessage[],
    userMessageText: string,
    options?: { continueFrom?: string; replaceMessageId?: string }
  ) => {
    setChatError(null);
    setIsStreaming(true);

    let accumulated = options?.continueFrom ?? '';
    setStreamingText(accumulated);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const consumeSseOnce = async (currentContinueFrom: string) => {
      let receivedDone = false;
      let streamError: string | null = null;

      const response = await fetch('/api/roleplay/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          character: {
            name: character.name,
            bio: character.bio,
            firstGreeting: character.firstGreeting,
            personality: character.personality,
            scenario: character.scenario,
            exampleDialogues: character.exampleDialogues,
            systemPrompt: character.systemPrompt,
            tags: character.tags,
            speakingStyle: character.speakingStyle,
            tone: character.tone,
            temperature: character.temperature,
          },
          userPersona: {
            name: activePersona.name,
            personality: activePersona.personality,
            tags: activePersona.tags,
          },
          history: historyBeforeNew.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          userMessage: userMessageText,
          continueFrom: currentContinueFrom || undefined,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(errBody || `Server xatosi: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Oqimli javobni o‘qib bo‘lmadi.');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      const processLine = (rawLine: string) => {
        const trimmed = rawLine.trim();
        if (!trimmed.startsWith('data:')) return;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr) return;

        let evt: {
          type?: 'delta' | 'done' | 'incomplete' | 'error';
          text?: string;
          error?: string;
        };
        try {
          evt = JSON.parse(jsonStr);
        } catch {
          return;
        }

        if (evt.type === 'delta' && evt.text) {
          accumulated += evt.text;
          setStreamingText(accumulated);
        } else if (evt.type === 'done') {
          if (evt.text) accumulated = evt.text;
          receivedDone = true;
        } else if (evt.type === 'incomplete') {
          streamError = evt.error || 'Javob to‘liq tugamadi.';
        } else if (evt.type === 'error') {
          streamError = evt.error || 'Gemini API xatosi yuz berdi.';
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          processLine(line);
        }
      }

      // Flush trailing UTF-8 bytes and any final SSE line without a trailing newline
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const line of buffer.split('\n')) {
          processLine(line);
        }
      }

      return { receivedDone, streamError };
    };

    const persistAssistantMessage = (content: string) => {
      const cleanContent = content.trim();
      if (!cleanContent) return;
      const now = Date.now();
      const replaceId = options?.replaceMessageId;
      const targetId = replaceId ?? makeSafeId('msg');
      const modelMsg: ChatMessage = {
        id: targetId,
        ownerId,
        chatId: chat.id,
        role: 'model',
        content: cleanContent,
        createdAtMs: now,
        updatedAtMs: now,
      };

      const nextCount = historyBeforeNew.length + 2;
      setMessagesByChat((prev) => {
        const existing = prev[chat.id] ?? [];
        const hasExisting = Boolean(replaceId && existing.some((m) => m.id === replaceId));
        const next = hasExisting
          ? existing.map((m) =>
              m.id === replaceId ? { ...m, content: cleanContent, updatedAtMs: now } : m
            )
          : [...existing, modelMsg];
        if (!user) saveLocalMessages(chat.id, next);
        return { ...prev, [chat.id]: next };
      });

      setChats((prev) => {
        const next = prev.map((c) =>
          c.id === chat.id
            ? {
                ...c,
                lastMessagePreview: cleanContent.slice(0, 160),
                messageCount: nextCount,
                updatedAtMs: now,
              }
            : c
        );
        if (!user) saveLocalChats(next);
        return next;
      });

      if (user) {
        const msgWrite = replaceId
          ? updateCloudMessage(chat.id, replaceId, cleanContent)
          : createCloudMessage(user.uid, modelMsg);
        void Promise.all([
          msgWrite,
          updateCloudChat(chat.id, {
            lastMessagePreview: cleanContent.slice(0, 160),
            messageCount: nextCount,
          }),
        ]).catch((err) => console.error('Cloud reply save error:', err));
      }
    };

    try {
      let finished = false;
      let lastError: string | null = null;
      const maxClientAttempts = 3;

      for (let attempt = 0; attempt < maxClientAttempts; attempt++) {
        if (controller.signal.aborted) break;
        try {
          const res = await consumeSseOnce(accumulated);
          lastError = res.streamError;
          if (res.receivedDone) {
            finished = true;
            break;
          }
          // If upstream explicitly reported a non-network Gemini API error with no text, stop retrying
          if (!accumulated.trim() && lastError && /api_key|api key|permission|400|403|404/i.test(lastError)) {
            break;
          }
        } catch (err) {
          if ((err as Error).name === 'AbortError') throw err;
          lastError = err instanceof Error ? err.message : 'Ulanish uzildi.';
        }

        if (attempt < maxClientAttempts - 1) {
          await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        }
      }

      if (accumulated.trim()) {
        persistAssistantMessage(accumulated);
        if (!finished) {
          setChatError(
            lastError || 'Javob tarmoq sababli uzilib qoldi. "Davom ettirish" tugmasini bosing.'
          );
        }
      } else {
        setChatError(lastError || 'Model javob qaytarmadi. Iltimos, qayta urinib ko‘ring.');
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        if (accumulated.trim()) {
          persistAssistantMessage(accumulated);
        }
      } else {
        if (accumulated.trim()) {
          persistAssistantMessage(accumulated);
        }
        setChatError(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
      }
    } finally {
      setIsStreaming(false);
      setStreamingText('');
      abortControllerRef.current = null;
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!activeChat || !activeCharacter || isStreaming) return;
    const now = Date.now();
    const userMsg: ChatMessage = {
      id: makeSafeId('msg'),
      ownerId,
      chatId: activeChat.id,
      role: 'user',
      content: text,
      createdAtMs: now,
      updatedAtMs: now,
    };

    const prevHistory = messagesByChat[activeChat.id] ?? [];
    const nextHistory = [...prevHistory, userMsg];

    setMessagesByChat((prev) => {
      if (!user) saveLocalMessages(activeChat.id, nextHistory);
      return { ...prev, [activeChat.id]: nextHistory };
    });

    setChats((prev) => {
      const next = prev.map((c) =>
        c.id === activeChat.id
          ? {
              ...c,
              lastMessagePreview: text.slice(0, 160),
              messageCount: nextHistory.length,
              updatedAtMs: now,
            }
          : c
      );
      if (!user) saveLocalChats(next);
      return next;
    });

    if (user) {
      void Promise.all([
        createCloudMessage(user.uid, userMsg),
        updateCloudChat(activeChat.id, {
          lastMessagePreview: text.slice(0, 160),
          messageCount: nextHistory.length,
        }),
      ]).catch((err) => console.error('Cloud message save error:', err));
    }

    await streamAssistantReply(activeChat, activeCharacter, prevHistory, text);
  };

  const handleContinueLast = async () => {
    if (!activeChat || !activeCharacter || isStreaming) return;
    const current = messagesByChat[activeChat.id] ?? [];
    if (current.length < 2) return;
    const last = current[current.length - 1];
    if (last.role !== 'model') return;

    const withoutLast = current.slice(0, -1);
    const lastUserIdx = [...withoutLast].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const actualUserIdx = withoutLast.length - 1 - lastUserIdx;
    const promptMsg = withoutLast[actualUserIdx];
    const historyBeforePrompt = withoutLast.slice(0, actualUserIdx);

    setMessagesByChat((prev) => {
      if (!user) saveLocalMessages(activeChat.id, withoutLast);
      return { ...prev, [activeChat.id]: withoutLast };
    });

    await streamAssistantReply(activeChat, activeCharacter, historyBeforePrompt, promptMsg.content, {
      continueFrom: last.content,
      replaceMessageId: last.id,
    });
  };

  const handleRegenerateLast = async () => {
    if (!activeChat || !activeCharacter || isStreaming) return;
    const current = messagesByChat[activeChat.id] ?? [];
    if (current.length < 2) return;
    const last = current[current.length - 1];
    if (last.role !== 'model') return;

    const withoutLast = current.slice(0, -1);
    const lastUserIdx = [...withoutLast].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const actualUserIdx = withoutLast.length - 1 - lastUserIdx;
    const promptMsg = withoutLast[actualUserIdx];
    const historyBeforePrompt = withoutLast.slice(0, actualUserIdx);

    setMessagesByChat((prev) => {
      if (!user) saveLocalMessages(activeChat.id, withoutLast);
      return { ...prev, [activeChat.id]: withoutLast };
    });

    if (user) {
      void deleteCloudMessage(activeChat.id, last.id).catch((err) =>
        console.error('Cloud message delete error:', err)
      );
    }

    await streamAssistantReply(activeChat, activeCharacter, historyBeforePrompt, promptMsg.content);
  };

  const handleEditMessage = async (messageId: string, newContent: string) => {
    if (!activeChat) return;
    setMessagesByChat((prev) => {
      const next = (prev[activeChat.id] ?? []).map((m) =>
        m.id === messageId ? { ...m, content: newContent, updatedAtMs: Date.now() } : m
      );
      if (!user) saveLocalMessages(activeChat.id, next);
      return { ...prev, [activeChat.id]: next };
    });
    if (user) {
      await updateCloudMessage(activeChat.id, messageId, newContent);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeChat) return;
    setMessagesByChat((prev) => {
      const next = (prev[activeChat.id] ?? []).filter((m) => m.id !== messageId);
      if (!user) saveLocalMessages(activeChat.id, next);
      return { ...prev, [activeChat.id]: next };
    });
    if (user) {
      await deleteCloudMessage(activeChat.id, messageId);
    }
  };

  return (
    <div className="h-[100dvh] w-full bg-[#131314] text-[#e3e3e3] flex overflow-hidden">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
        />
      )}

      {/* Minimalist Gemini Dark Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-[#18191b] border-r border-[#242629] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Row */}
        <div className="px-4 py-3.5 flex items-center justify-between border-b border-[#242629]">
          <button
            type="button"
            onClick={() => {
              setActiveView('home');
              setSidebarOpen(false);
            }}
            className="text-base font-display font-semibold tracking-tight text-[#e3e3e3] whitespace-nowrap"
          >
            Nocturne RP
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Menyuni yopish"
            className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#9aa0a6] hover:bg-[#242629]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Primary Action: Create Character */}
        <div className="p-3">
          <button
            type="button"
            onClick={() => {
              setEditingCharacter(null);
              setActiveView('character-editor');
              setSidebarOpen(false);
            }}
            className="min-h-[44px] w-full flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-[#1e1f20] border border-[#2c2e33] text-sm font-medium text-[#e3e3e3] hover:bg-[#282a2c] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#a8c7fa] shrink-0" />
            <span>Personaj yaratish</span>
          </button>
        </div>

        {/* Scrollable Sidebar Lists */}
        <div className="flex-1 overflow-y-auto px-3 space-y-5 pb-4">
          {/* Characters List */}
          <div className="space-y-1.5">
            <div className="px-2 flex items-center justify-between text-xs font-medium text-[#9aa0a6]">
              <span>Personajlar</span>
              <span className="font-mono-tabular">{characters.length}</span>
            </div>

            {characters.map((char) => {
              const isSelected = activeView === 'chat' && activeCharacter?.id === char.id;
              return (
                <div
                  key={char.id}
                  className={`flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors ${
                    isSelected ? 'bg-[#282a2c]' : 'hover:bg-[#1e1f20]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void startChatWithCharacter(char)}
                    className="flex-1 min-w-0 flex items-center gap-2.5 text-left min-h-[40px]"
                  >
                    <Avatar src={char.photo} name={char.name} size="xs" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-[#e3e3e3] truncate">
                        {char.name}
                      </div>
                      <div className="text-[11px] text-[#9aa0a6] truncate">
                        {char.tags.slice(0, 2).join(' · ') || 'Roleplay'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCharacter(char);
                      setActiveView('character-editor');
                      setSidebarOpen(false);
                    }}
                    aria-label={`${char.name} ni tahrirlash`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9aa0a6] hover:text-[#e3e3e3] hover:bg-[#303236] shrink-0"
                  >
                    <PenLine className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Recent Chats */}
          <div className="space-y-1.5">
            <div className="px-2 flex items-center justify-between text-xs font-medium text-[#9aa0a6]">
              <span>So‘nggi suhbatlar</span>
              <span className="font-mono-tabular">{chats.length}</span>
            </div>

            {chats.length === 0 ? (
              <p className="px-2 text-xs text-[#747775]">
                Hozircha suhbat yo‘q. Personaj tanlab boshlang.
              </p>
            ) : (
              chats.map((chat) => {
                const isSelected = activeView === 'chat' && activeChatId === chat.id;
                const char = characters.find((c) => c.id === chat.characterId);
                return (
                  <div
                    key={chat.id}
                    className={`flex items-center gap-1.5 rounded-xl px-2 py-1.5 transition-colors group ${
                      isSelected ? 'bg-[#282a2c]' : 'hover:bg-[#1e1f20]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openExistingChat(chat)}
                      className="flex-1 min-w-0 flex items-center gap-2.5 text-left min-h-[40px]"
                    >
                      <MessageSquare className="w-4 h-4 text-[#9aa0a6] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[#e3e3e3] truncate">
                          {char?.name || chat.title}
                        </div>
                        <div className="text-[11px] text-[#747775] truncate">
                          {chat.lastMessagePreview || 'Suhbat'}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteChat(chat.id)}
                      aria-label="Suhbatni o'chirish"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#747775] hover:text-[#f2b8b5] hover:bg-[#303236] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Sidebar Bottom Utility Zone */}
        <div className="p-3 border-t border-[#242629] space-y-2">
          <PWAInstallButton />

          {/* User Persona Trigger */}
          <button
            type="button"
            onClick={() => {
              setActiveView('user-persona');
              setSidebarOpen(false);
            }}
            className={`min-h-[44px] w-full flex items-center gap-3 px-3 py-2 rounded-xl border transition-colors text-left ${
              activeView === 'user-persona'
                ? 'bg-[#282a2c] border-[#a8c7fa] text-[#e3e3e3]'
                : 'bg-[#1e1f20] border-[#2c2e33] text-[#e3e3e3] hover:bg-[#282a2c]'
            }`}
          >
            <Avatar src={activePersona.photo} name={activePersona.name} size="xs" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium truncate">User: {activePersona.name}</div>
              <div className="text-[11px] text-[#9aa0a6] font-mono-tabular truncate">
                {countWords(activePersona.personality).toLocaleString()} / 6,000 so‘z
              </div>
            </div>
            <UserIcon className="w-4 h-4 text-[#9aa0a6] shrink-0" />
          </button>

          {/* Google Account Cloud Sync */}
          {user ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1">
              <span className="text-[11px] text-[#9aa0a6] truncate">
                {loadingCloud ? 'Yuklanmoqda...' : user.email}
              </span>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label="Chiqish"
                className="min-h-[36px] px-2.5 rounded-lg text-xs text-[#c4c7c5] hover:bg-[#242629] flex items-center gap-1.5 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Chiqish</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              className="min-h-[44px] w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#c4c7c5] hover:text-[#e3e3e3] hover:bg-[#1e1f20] transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 text-[#a8c7fa]" />
              <span>Google bilan bulutli saqlash</span>
            </button>
          )}

          {authError && <p className="text-[11px] text-[#f2b8b5] px-2">{authError}</p>}
        </div>
      </aside>

      {/* Main Content Viewport */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0">
        {activeView === 'character-editor' ? (
          <CharacterEditor
            initialCharacter={editingCharacter}
            ownerId={ownerId}
            onSave={handleSaveCharacter}
            onCancel={() => setActiveView(activeChatId ? 'chat' : 'home')}
            onDelete={editingCharacter ? handleDeleteCharacter : undefined}
          />
        ) : activeView === 'user-persona' ? (
          <UserPersonaEditor
            personas={personas}
            activePersona={activePersona}
            ownerId={ownerId}
            onSavePersona={handleSavePersona}
            onSelectActive={handleSelectActivePersona}
            onBack={() => setActiveView(activeChatId ? 'chat' : 'home')}
          />
        ) : activeView === 'chat' && activeChat && activeCharacter ? (
          <ChatView
            character={activeCharacter}
            userPersona={activePersona}
            messages={activeMessages}
            isStreaming={isStreaming}
            streamingText={streamingText}
            errorMsg={chatError}
            onSendMessage={(t) => void handleSendMessage(t)}
            onStopStreaming={() => abortControllerRef.current?.abort()}
            onContinueLast={() => void handleContinueLast()}
            onRegenerateLast={() => void handleRegenerateLast()}
            onEditMessage={(id, content) => void handleEditMessage(id, content)}
            onDeleteMessage={(id) => void handleDeleteMessage(id)}
            onOpenSidebar={() => setSidebarOpen(true)}
            onEditCharacter={() => {
              setEditingCharacter(activeCharacter);
              setActiveView('character-editor');
            }}
            onEditUserPersona={() => setActiveView('user-persona')}
            onNewChat={() => void startChatWithCharacter(activeCharacter)}
          />
        ) : (
          /* Minimalist Gemini-Style Home / Character Studio */
          <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
            {/* Mobile Top Header */}
            <header className="sticky top-0 z-20 bg-[#131314]/95 backdrop-blur-md border-b border-[#242629] px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Menyuni ochish"
                  className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#c4c7c5] hover:bg-[#1e1f20]"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <span className="text-base font-display font-semibold text-[#e3e3e3] lg:hidden">
                  Nocturne RP
                </span>
                <span className="hidden lg:inline text-sm text-[#9aa0a6]">
                  Roleplay studiyasi · Faol profil: <strong className="text-[#e3e3e3] font-medium">{activePersona.name}</strong>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveView('user-persona')}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1e1f20] border border-[#2c2e33] text-xs font-medium text-[#e3e3e3] hover:bg-[#282a2c] transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <Avatar src={activePersona.photo} name={activePersona.name} size="xs" />
                  <span>User bo‘limi</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCharacter(null);
                    setActiveView('character-editor');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#a8c7fa] text-[#062e6f] text-xs sm:text-sm font-medium hover:bg-[#b8d2fb] transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Yangi personaj</span>
                </button>
              </div>
            </header>

            <div className="flex-1 px-4 sm:px-8 py-10 max-w-5xl w-full mx-auto space-y-10">
              {/* Quiet Gemini Greeting */}
              <div className="space-y-3 max-w-2xl">
                <h1 className="text-3xl sm:text-4xl font-display font-semibold tracking-tight text-[#e3e3e3]">
                  Salom, {activePersona.name}
                </h1>
                <p className="text-sm sm:text-base text-[#9aa0a6] leading-relaxed">
                  Personaj tanlang yoki ko‘rsatmalar asosida yangisini yarating. Gemini AI siz yozgan har bir personality, ssenariy, dialog namunasi va tizim qoidasiga qat’iy amal qiladi.
                </p>
              </div>

              {/* Characters Grid */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-medium text-[#9aa0a6]">Personajlaringiz</h2>
                  <span className="font-mono-tabular text-xs text-[#747775]">
                    {characters.length} ta personaj
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {characters.map((char) => (
                    <div
                      key={char.id}
                      className="rounded-2xl bg-[#1e1f20] border border-[#2c2e33] p-5 flex flex-col justify-between gap-4 hover:border-[#3c4043] transition-colors"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <Avatar src={char.photo} name={char.name} size="lg" />
                            <div className="min-w-0">
                              <h3 className="text-base font-semibold text-[#e3e3e3] truncate">
                                {char.name}
                              </h3>
                              <p className="text-xs text-[#9aa0a6] truncate mt-0.5">
                                {char.tags.join(' · ') || 'Roleplay'}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingCharacter(char);
                              setActiveView('character-editor');
                            }}
                            aria-label={`${char.name} ni tahrirlash`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9aa0a6] hover:text-[#e3e3e3] hover:bg-[#282a2c] shrink-0"
                          >
                            <PenLine className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-sm text-[#c4c7c5] leading-relaxed line-clamp-3">
                          {char.bio || char.personality || 'Tavsif kiritilmagan.'}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#2a2c30] flex items-center justify-between gap-3">
                        <div className="text-xs text-[#9aa0a6] font-mono-tabular truncate">
                          <span>T {char.temperature.toFixed(2)}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{char.tone || 'Samimiy'}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void startChatWithCharacter(char)}
                          className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#282a2c] text-[#a8c7fa] text-xs font-medium hover:bg-[#323539] transition-colors whitespace-nowrap shrink-0"
                        >
                          Suhbatni boshlash
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <OfflineIndicator />
    </div>
  );
}
