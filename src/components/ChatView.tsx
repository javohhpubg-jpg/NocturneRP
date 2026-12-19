import {
  ArrowRight,
  Check,
  Copy,
  Edit3,
  FileText,
  Menu,
  PenLine,
  RotateCcw,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { countWords, type Character, type ChatMessage, type UserPersona } from '../types';
import { Avatar } from './Avatar';

interface ChatViewProps {
  character: Character;
  userPersona: UserPersona;
  messages: ChatMessage[];
  isStreaming: boolean;
  streamingText: string;
  errorMsg: string | null;
  onSendMessage: (text: string) => void;
  onStopStreaming: () => void;
  onContinueLast: () => void;
  onRegenerateLast: () => void;
  onEditMessage: (messageId: string, newContent: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onOpenSidebar: () => void;
  onEditCharacter: () => void;
  onEditUserPersona: () => void;
  onNewChat: () => void;
}

function renderRoleplayFormattedText(content: string) {
  const lines = content.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*[^*]+\*)/g);
    return (
      <Fragment key={lineIdx}>
        {parts.map((part, pIdx) => {
          if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return (
              <em key={pIdx} className="italic text-[#9aa0a6]">
                {part.slice(1, -1)}
              </em>
            );
          }
          return <span key={pIdx}>{part}</span>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </Fragment>
    );
  });
}

export function ChatView({
  character,
  userPersona,
  messages,
  isStreaming,
  streamingText,
  errorMsg,
  onSendMessage,
  onStopStreaming,
  onContinueLast,
  onRegenerateLast,
  onEditMessage,
  onDeleteMessage,
  onOpenSidebar,
  onEditCharacter,
  onEditUserPersona,
  onNewChat,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showRulesDrawer, setShowRulesDrawer] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText]);

  const handleTextareaChange = (val: string) => {
    setInput(val);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  };

  const submitMessage = () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    onSendMessage(trimmed);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const totalRuleWords =
    countWords(character.personality) +
    countWords(character.scenario) +
    countWords(character.exampleDialogues) +
    countWords(character.systemPrompt) +
    countWords(userPersona.personality);

  const lastMessage = messages[messages.length - 1];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#131314] relative">
      {/* Compact Minimalist Gemini Top Bar */}
      <header className="sticky top-0 z-20 bg-[#131314]/95 backdrop-blur-md border-b border-[#242629] px-3 sm:px-6 py-2.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Menyuni ochish"
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#c4c7c5] hover:bg-[#1e1f20] transition-colors shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <Avatar src={character.photo} name={character.name} size="sm" />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-[#e3e3e3] truncate">
                {character.name}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#9aa0a6] min-w-0">
              <span className="truncate">{character.tone || 'Samimiy'}</span>
              <span aria-hidden="true" className="shrink-0">·</span>
              <span className="font-mono-tabular shrink-0 whitespace-nowrap">T {character.temperature.toFixed(2)}</span>
              <span aria-hidden="true" className="hidden sm:inline shrink-0">·</span>
              <span className="hidden sm:inline truncate">Siz: {userPersona.name}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowRulesDrawer(true)}
            className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-[#c4c7c5] hover:bg-[#1e1f20] transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-[#a8c7fa]" />
            <span className="hidden sm:inline">Ko‘rsatmalar</span>
          </button>
          <button
            type="button"
            onClick={onEditCharacter}
            aria-label="Personajni tahrirlash"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#c4c7c5] hover:bg-[#1e1f20] transition-colors"
          >
            <PenLine className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNewChat}
            className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-[#e3e3e3] bg-[#1e1f20] border border-[#2c2e33] hover:bg-[#282a2c] transition-colors whitespace-nowrap"
          >
            Yangi suhbat
          </button>
        </div>
      </header>

      {/* Scrollable Chat Stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {/* Quiet Scenario Header (only at start of chat) */}
          <div className="pb-4 border-b border-[#202124] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs text-[#9aa0a6]">
                {character.tags.join(' · ') || 'Roleplay'}
              </p>
              {character.bio && (
                <p className="text-xs text-[#c4c7c5] leading-relaxed">{character.bio}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onEditUserPersona}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#1e1f20] border border-[#2c2e33] text-xs text-[#c4c7c5] hover:text-[#e3e3e3] hover:bg-[#282a2c] transition-colors flex items-center gap-2 self-start sm:self-center shrink-0 whitespace-nowrap"
            >
              <Avatar src={userPersona.photo} name={userPersona.name} size="xs" />
              <span>Siz: {userPersona.name}</span>
            </button>
          </div>

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isEditing = editingMsgId === msg.id;

            if (isUser) {
              return (
                <div key={msg.id} className="flex flex-col items-end gap-1.5 group">
                  <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl bg-[#1e1f20] border border-[#2c2e33] px-4 py-3 text-[15px] text-[#e3e3e3] leading-relaxed">
                    {isEditing ? (
                      <div className="space-y-2 min-w-[240px]">
                        <textarea
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          rows={3}
                          className="w-full rounded-lg bg-[#131314] border border-[#3c4043] p-2.5 text-sm text-[#e3e3e3] focus:outline-none focus:border-[#a8c7fa]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="min-h-[36px] px-3 py-1 rounded-lg text-xs text-[#9aa0a6] hover:bg-[#282a2c]"
                          >
                            Bekor
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingValue.trim()) {
                                onEditMessage(msg.id, editingValue.trim());
                              }
                              setEditingMsgId(null);
                            }}
                            className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium bg-[#a8c7fa] text-[#062e6f]"
                          >
                            Saqlash
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="whitespace-pre-wrap break-words">
                        {renderRoleplayFormattedText(msg.content)}
                      </div>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsgId(msg.id);
                          setEditingValue(msg.content);
                        }}
                        aria-label="Xabarni tahrirlash"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9aa0a6] hover:text-[#e3e3e3] hover:bg-[#1e1f20]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(msg.id)}
                        aria-label="Xabarni o'chirish"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9aa0a6] hover:text-[#f2b8b5] hover:bg-[#1e1f20]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex items-start gap-3.5 group">
                <Avatar src={character.photo} name={character.name} size="sm" className="mt-0.5" />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2 text-xs text-[#9aa0a6]">
                    <span className="font-medium text-[#e3e3e3]">{character.name}</span>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        rows={4}
                        className="w-full rounded-xl bg-[#1e1f20] border border-[#3c4043] p-3 text-sm text-[#e3e3e3] focus:outline-none focus:border-[#a8c7fa]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (editingValue.trim()) {
                              onEditMessage(msg.id, editingValue.trim());
                            }
                            setEditingMsgId(null);
                          }}
                          className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium bg-[#a8c7fa] text-[#062e6f]"
                        >
                          Saqlash
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMsgId(null)}
                          className="min-h-[36px] px-3 py-1 rounded-lg text-xs text-[#9aa0a6] hover:bg-[#1e1f20]"
                        >
                          Bekor
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[15px] text-[#e3e3e3] leading-[1.7] whitespace-pre-wrap break-words">
                      {renderRoleplayFormattedText(msg.content)}
                    </div>
                  )}

                  {!isEditing && (
                    <div className="flex items-center gap-1 pt-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        aria-label="Nusxa olish"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9aa0a6] hover:text-[#e3e3e3] hover:bg-[#1e1f20]"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-[#a8c7fa]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsgId(msg.id);
                          setEditingValue(msg.content);
                        }}
                        aria-label="Tahrirlash"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9aa0a6] hover:text-[#e3e3e3] hover:bg-[#1e1f20]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {lastMessage?.id === msg.id && messages.length > 1 && !isStreaming && (
                        <>
                          <button
                            type="button"
                            onClick={onContinueLast}
                            aria-label="Davom ettirish"
                            className="min-h-[36px] px-2.5 flex items-center gap-1 rounded-lg text-xs text-[#a8c7fa] hover:bg-[#1e1f20]"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                            <span>Davom ettirish</span>
                          </button>
                          <button
                            type="button"
                            onClick={onRegenerateLast}
                            aria-label="Qayta yozdirish"
                            className="min-h-[36px] px-2.5 flex items-center gap-1 rounded-lg text-xs text-[#9aa0a6] hover:text-[#e3e3e3] hover:bg-[#1e1f20]"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Qayta</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(msg.id)}
                        aria-label="O'chirish"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9aa0a6] hover:text-[#f2b8b5] hover:bg-[#1e1f20]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Streaming Draft Reply */}
          {isStreaming && (
            <div className="flex items-start gap-3.5">
              <Avatar src={character.photo} name={character.name} size="sm" className="mt-0.5" />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="text-xs font-medium text-[#e3e3e3]">{character.name}</div>
                <div className="text-[15px] text-[#e3e3e3] leading-[1.7] whitespace-pre-wrap break-words">
                  {streamingText ? (
                    renderRoleplayFormattedText(streamingText)
                  ) : (
                    <span className="text-[#9aa0a6]">Javob tayyorlanmoqda...</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-[#3c1918] border border-[#8c1d18] px-4 py-3 text-sm text-[#f2b8b5]">
              {errorMsg}
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Gemini-Style Minimalist Bottom Composer */}
      <div className="bg-[#131314] border-t border-[#202124] px-3 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-end gap-2 rounded-3xl bg-[#1e1f20] border border-[#2c2e33] px-4 py-2 focus-within:border-[#44474e] transition-colors">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => handleTextareaChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`${character.name}ga xabar yozing...`}
              className="flex-1 bg-transparent py-2 text-[15px] text-[#e3e3e3] placeholder-[#747775] resize-none focus:outline-none max-h-[180px] leading-relaxed"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={onStopStreaming}
                aria-label="To‘xtatish"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#282a2c] text-[#e3e3e3] hover:bg-[#35373b] transition-colors shrink-0"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={submitMessage}
                disabled={!input.trim()}
                aria-label="Yuborish"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#a8c7fa] text-[#062e6f] hover:bg-[#b8d2fb] disabled:bg-[#282a2c] disabled:text-[#747775] transition-colors shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="mt-1.5 text-center text-[11px] text-[#747775] font-mono-tabular">
            Faol ko‘rsatmalar: {totalRuleWords.toLocaleString()} so‘z · {character.speakingStyle || 'Standart uslub'}
          </p>
        </div>
      </div>

      {/* Rules & Active Memory Inspection Drawer */}
      {showRulesDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/65">
          <div className="w-full max-w-lg bg-[#131314] border-l border-[#242629] h-full flex flex-col">
            <div className="px-5 py-4 border-b border-[#242629] flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-[#e3e3e3]">Faol ko‘rsatmalar xotirasi</h3>
                <p className="text-xs text-[#9aa0a6]">
                  Har bir javobda Gemini quyidagi barcha qoidalarga amal qiladi
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesDrawer(false)}
                aria-label="Yopish"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#c4c7c5] hover:bg-[#1e1f20]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
              <div className="space-y-1">
                <div className="text-xs font-medium text-[#a8c7fa]">
                  Qat’iy System Prompt ({countWords(character.systemPrompt).toLocaleString()} so‘z)
                </div>
                <p className="text-xs text-[#c4c7c5] whitespace-pre-wrap leading-relaxed bg-[#1e1f20] border border-[#2c2e33] rounded-xl p-3">
                  {character.systemPrompt || 'Kiritilmagan'}
                </p>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-[#a8c7fa]">
                  Character Personality ({countWords(character.personality).toLocaleString()} so‘z)
                </div>
                <p className="text-xs text-[#c4c7c5] whitespace-pre-wrap leading-relaxed bg-[#1e1f20] border border-[#2c2e33] rounded-xl p-3">
                  {character.personality || 'Kiritilmagan'}
                </p>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-[#a8c7fa]">
                  Scenario ({countWords(character.scenario).toLocaleString()} so‘z)
                </div>
                <p className="text-xs text-[#c4c7c5] whitespace-pre-wrap leading-relaxed bg-[#1e1f20] border border-[#2c2e33] rounded-xl p-3">
                  {character.scenario || 'Kiritilmagan'}
                </p>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-[#a8c7fa]">
                  Example Dialogues ({countWords(character.exampleDialogues).toLocaleString()} so‘z)
                </div>
                <p className="text-xs text-[#c4c7c5] whitespace-pre-wrap leading-relaxed bg-[#1e1f20] border border-[#2c2e33] rounded-xl p-3">
                  {character.exampleDialogues || 'Kiritilmagan'}
                </p>
              </div>

              <div className="space-y-1">
                <div className="text-xs font-medium text-[#a8c7fa]">
                  User Persona: {userPersona.name} ({countWords(userPersona.personality).toLocaleString()} so‘z)
                </div>
                <p className="text-xs text-[#9aa0a6] mb-1">
                  Teglar: {userPersona.tags.join(' · ') || 'Tanlanmagan'}
                </p>
                <p className="text-xs text-[#c4c7c5] whitespace-pre-wrap leading-relaxed bg-[#1e1f20] border border-[#2c2e33] rounded-xl p-3">
                  {userPersona.personality || 'Kiritilmagan'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
