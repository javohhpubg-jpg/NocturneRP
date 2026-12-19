import { ArrowLeft, Check, ImagePlus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  compressImageToDataUrl,
  countWords,
  makeSafeId,
  USER_PERSONA_TAGS,
  WORD_LIMITS,
  type UserPersona,
  type UserPersonaTag,
} from '../types';
import { Avatar } from './Avatar';
import { WordCounterTextarea } from './WordCounterTextarea';

interface UserPersonaEditorProps {
  personas: UserPersona[];
  activePersona: UserPersona;
  ownerId: string;
  onSavePersona: (persona: UserPersona, isNew: boolean) => Promise<void> | void;
  onSelectActive: (personaId: string) => Promise<void> | void;
  onBack: () => void;
}

export function UserPersonaEditor({
  personas,
  activePersona,
  ownerId,
  onSavePersona,
  onSelectActive,
  onBack,
}: UserPersonaEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [editingId, setEditingId] = useState<string>(activePersona.id);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  const [name, setName] = useState(activePersona.name);
  const [photo, setPhoto] = useState(activePersona.photo);
  const [personality, setPersonality] = useState(activePersona.personality);
  const [tags, setTags] = useState<UserPersonaTag[]>(activePersona.tags);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isCreatingNew) return;
    const found = personas.find((p) => p.id === editingId) ?? activePersona;
    if (found) {
      setName(found.name);
      setPhoto(found.photo);
      setPersonality(found.personality);
      setTags(found.tags);
    }
  }, [editingId, personas, activePersona, isCreatingNew]);

  const startNewPersona = () => {
    setIsCreatingNew(true);
    setName('');
    setPhoto('');
    setPersonality('');
    setTags(['Affectionate']);
    setErrorMsg('');
  };

  const selectPersonaToEdit = async (persona: UserPersona) => {
    setIsCreatingNew(false);
    setEditingId(persona.id);
    setErrorMsg('');
    if (!persona.isActive) {
      await onSelectActive(persona.id);
    }
  };

  const toggleTag = (tag: UserPersonaTag) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageToDataUrl(file, 220);
      setPhoto(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rasmni yuklab bo‘lmadi.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Ismingizni kiriting.');
      return;
    }
    if (countWords(personality) > WORD_LIMITS.userPersonality) {
      setErrorMsg(
        `User Personality ${WORD_LIMITS.userPersonality.toLocaleString()} ta so‘zdan oshmasligi kerak.`
      );
      return;
    }

    setErrorMsg('');
    setSaving(true);
    try {
      const existing = isCreatingNew ? null : personas.find((p) => p.id === editingId);
      const now = Date.now();
      const targetId = existing?.id ?? makeSafeId('persona');
      const nextPersona: UserPersona = {
        id: targetId,
        ownerId: existing?.ownerId ?? ownerId,
        name: name.trim(),
        photo,
        personality: personality.trim(),
        tags,
        isActive: true,
        createdAtMs: existing?.createdAtMs ?? now,
        updatedAtMs: now,
      };
      await onSavePersona(nextPersona, isCreatingNew || !existing);
      setIsCreatingNew(false);
      setEditingId(targetId);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Saqlashda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#131314]">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-[#131314]/95 backdrop-blur-md border-b border-[#242629] px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Orqaga"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#c4c7c5] hover:bg-[#1e1f20] transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-semibold text-[#e3e3e3] truncate">
              Foydalanuvchi profili (User Persona)
            </h1>
            <p className="text-xs text-[#9aa0a6] truncate">
              Gemini bu bo‘limdagi har bir so‘z va tegni suhbatda eslab qoladi
            </p>
          </div>
        </div>

        <button
          type="submit"
          form="user-persona-form"
          disabled={saving}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#a8c7fa] text-[#062e6f] text-sm font-medium hover:bg-[#b8d2fb] disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Check className="w-4 h-4" />
          <span>{saving ? 'Saqlanmoqda...' : savedNotice ? 'Saqlandi' : 'Saqlash'}</span>
        </button>
      </div>

      {/* Saved Personas Switcher */}
      <div className="border-b border-[#242629] px-4 sm:px-6 py-2.5 overflow-x-auto">
        <div className="flex items-center gap-2 max-w-4xl mx-auto">
          {personas.map((p) => {
            const selected = !isCreatingNew && p.id === editingId;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => void selectPersonaToEdit(p)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 border transition-colors whitespace-nowrap shrink-0 ${
                  selected
                    ? 'bg-[#282a2c] border-[#a8c7fa] text-[#e3e3e3]'
                    : 'bg-[#1e1f20] border-[#2c2e33] text-[#9aa0a6] hover:text-[#e3e3e3]'
                }`}
              >
                <Avatar src={p.photo} name={p.name} size="xs" />
                <span>{p.name}</span>
                {p.isActive && <span className="text-[#a8c7fa]">· Faol</span>}
              </button>
            );
          })}
          <button
            type="button"
            onClick={startNewPersona}
            className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium bg-[#1e1f20] border border-dashed border-[#3c4043] text-[#c4c7c5] hover:bg-[#282a2c] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Yangi profil</span>
          </button>
        </div>
      </div>

      <form
        id="user-persona-form"
        onSubmit={handleSubmit}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 pb-24"
      >
        <div className="max-w-4xl mx-auto space-y-6">
          {errorMsg && (
            <div className="rounded-xl bg-[#3c1918] border border-[#8c1d18] px-4 py-3 text-sm text-[#f2b8b5]">
              {errorMsg}
            </div>
          )}

          {/* Photo + Name */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="flex items-center gap-4">
              <Avatar src={photo} name={name || 'U'} size="xl" />
              <div className="flex flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1e1f20] border border-[#2c2e33] text-xs font-medium text-[#e3e3e3] hover:bg-[#282a2c] transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <ImagePlus className="w-4 h-4 text-[#a8c7fa]" />
                  <span>Rasm yuklash</span>
                </button>
                {photo && (
                  <button
                    type="button"
                    onClick={() => setPhoto('')}
                    className="text-xs text-[#9aa0a6] hover:text-[#f2b8b5] text-left"
                  >
                    Rasmni olib tashlash
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-2">
              <label htmlFor="user-persona-name" className="text-sm font-medium text-[#e3e3e3]">
                Ismingiz (User Name) <span className="text-[#a8c7fa]">*</span>
              </label>
              <input
                id="user-persona-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                placeholder="Masalan: Aziz"
                required
                className="w-full min-h-[44px] rounded-xl bg-[#1e1f20] border border-[#2c2e33] px-4 py-2.5 text-sm text-[#e3e3e3] placeholder-[#747775] focus:outline-none focus:border-[#a8c7fa]"
              />
            </div>
          </div>

          {/* User Persona Tags */}
          <div className="space-y-2.5">
            <span className="block text-sm font-medium text-[#e3e3e3]">
              Foydalanuvchi teglari
            </span>
            <div className="flex flex-wrap gap-2">
              {USER_PERSONA_TAGS.map((tag) => {
                const active = tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    aria-pressed={active}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#a8c7fa]/15 border-[#a8c7fa] text-[#a8c7fa]'
                        : 'bg-[#1e1f20] border-[#2c2e33] text-[#c4c7c5] hover:bg-[#282a2c]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* User's Character Personality (6000 words) */}
          <WordCounterTextarea
            id="user-persona-personality"
            label="User's Character personality"
            hint="O‘zingizning tashqi ko‘rinishingiz, fe’l-atvoringiz, qiziqishlaringiz, o‘tmishingiz va roleplaydagi odatlaringiz (6000 ta so‘zgacha)."
            value={personality}
            onChange={setPersonality}
            maxWords={WORD_LIMITS.userPersonality}
            rows={14}
            placeholder="O‘zingizning roleplay qahramoningiz haqida batafsil yozing. Gemini bu yerda yozilgan har bir detalni eslab qoladi..."
          />
        </div>
      </form>
    </div>
  );
}
