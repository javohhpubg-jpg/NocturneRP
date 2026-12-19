import { ArrowLeft, Check, ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  CHARACTER_TAGS,
  compressImageToDataUrl,
  countWords,
  makeSafeId,
  WORD_LIMITS,
  type Character,
  type CharacterTag,
} from '../types';
import { Avatar } from './Avatar';
import { WordCounterTextarea } from './WordCounterTextarea';

interface CharacterEditorProps {
  initialCharacter?: Character | null;
  ownerId: string;
  onSave: (character: Character, isNew: boolean) => Promise<void> | void;
  onCancel: () => void;
  onDelete?: (characterId: string) => Promise<void> | void;
}

type EditorSection = 'all' | 'identity' | 'persona' | 'directives' | 'voice';

const SPEAKING_STYLE_PRESETS = [
  'Sokin, adabiy va mayin (harakatlar *yulduzcha* ichida)',
  'Qisqa, ishonchli va himoyakor',
  'Iliq, samimiy va suhbatdosh',
  'Poetik, chuqur va hissiyotli',
  'Rasmiy, vazmin va nazokatli',
  'Hazilkash, erkin va jonli',
];

const TONE_PRESETS = [
  'Samimiy, iliq va vazmin',
  'Ehtirosli va yaqin',
  'Jiddiy, mehrli va qat’iyatli',
  'Sokin, sirli va chuqur',
  'G‘amxo‘r va qo‘llab-quvvatlovchi',
  'Yengil va erkalovchi',
];

export function CharacterEditor({
  initialCharacter,
  ownerId,
  onSave,
  onCancel,
  onDelete,
}: CharacterEditorProps) {
  const isNew = !initialCharacter;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [section, setSection] = useState<EditorSection>('all');
  const [name, setName] = useState(initialCharacter?.name ?? '');
  const [photo, setPhoto] = useState(initialCharacter?.photo ?? '');
  const [bio, setBio] = useState(initialCharacter?.bio ?? '');
  const [firstGreeting, setFirstGreeting] = useState(initialCharacter?.firstGreeting ?? '');
  const [personality, setPersonality] = useState(initialCharacter?.personality ?? '');
  const [scenario, setScenario] = useState(initialCharacter?.scenario ?? '');
  const [exampleDialogues, setExampleDialogues] = useState(initialCharacter?.exampleDialogues ?? '');
  const [systemPrompt, setSystemPrompt] = useState(initialCharacter?.systemPrompt ?? '');
  const [tags, setTags] = useState<CharacterTag[]>(initialCharacter?.tags ?? ['Romantic']);
  const [speakingStyle, setSpeakingStyle] = useState(
    initialCharacter?.speakingStyle ?? SPEAKING_STYLE_PRESETS[0]
  );
  const [tone, setTone] = useState(initialCharacter?.tone ?? TONE_PRESETS[0]);
  const [temperature, setTemperature] = useState<number>(initialCharacter?.temperature ?? 0.85);

  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const toggleTag = (tag: CharacterTag) => {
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

  const validateLimits = (): string | null => {
    if (!name.trim()) return 'Personaj ismini kiriting.';
    if (countWords(bio) > WORD_LIMITS.bio) return `Bio ${WORD_LIMITS.bio} ta so‘zdan oshmasligi kerak.`;
    if (countWords(firstGreeting) > WORD_LIMITS.firstGreeting)
      return `First Greeting ${WORD_LIMITS.firstGreeting} ta so‘zdan oshmasligi kerak.`;
    if (countWords(personality) > WORD_LIMITS.personality)
      return `Character Personality ${WORD_LIMITS.personality} ta so‘zdan oshmasligi kerak.`;
    if (countWords(scenario) > WORD_LIMITS.scenario)
      return `Scenario ${WORD_LIMITS.scenario} ta so‘zdan oshmasligi kerak.`;
    if (countWords(exampleDialogues) > WORD_LIMITS.exampleDialogues)
      return `Example Dialogues ${WORD_LIMITS.exampleDialogues} ta so‘zdan oshmasligi kerak.`;
    if (countWords(systemPrompt) > WORD_LIMITS.systemPrompt)
      return `System Prompt ${WORD_LIMITS.systemPrompt} ta so‘zdan oshmasligi kerak.`;
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateLimits();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setErrorMsg('');
    setSaving(true);
    try {
      const now = Date.now();
      const char: Character = {
        id: initialCharacter?.id ?? makeSafeId('char'),
        ownerId: initialCharacter?.ownerId ?? ownerId,
        name: name.trim(),
        photo,
        bio: bio.trim(),
        firstGreeting: firstGreeting.trim(),
        personality: personality.trim(),
        scenario: scenario.trim(),
        exampleDialogues: exampleDialogues.trim(),
        systemPrompt: systemPrompt.trim(),
        tags,
        speakingStyle: speakingStyle.trim(),
        tone: tone.trim(),
        temperature,
        createdAtMs: initialCharacter?.createdAtMs ?? now,
        updatedAtMs: now,
      };
      await onSave(char, isNew);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Saqlashda xatolik yuz berdi.');
    } finally {
      setSaving(false);
    }
  };

  const showIdentity = section === 'all' || section === 'identity';
  const showPersona = section === 'all' || section === 'persona';
  const showDirectives = section === 'all' || section === 'directives';
  const showVoice = section === 'all' || section === 'voice';

  const getTempLabel = (val: number) => {
    if (val <= 0.35) return 'Aniq va qat’iy';
    if (val <= 0.75) return 'Muvozanatli va tabiiy';
    if (val <= 1.25) return 'Hissiy va boy';
    return 'Yuqori ijodiy va erkin';
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#131314]">
      {/* Sticky Editor Header */}
      <div className="sticky top-0 z-20 bg-[#131314]/95 backdrop-blur-md border-b border-[#242629] px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Orqaga"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#c4c7c5] hover:bg-[#1e1f20] transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-semibold text-[#e3e3e3] truncate">
              {isNew ? 'Yangi personaj yaratish' : `${initialCharacter.name} — tahrirlash`}
            </h1>
            <p className="text-xs text-[#9aa0a6] truncate">
              Gemini har bir so‘z va qoidaga qat’iy amal qiladi
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isNew && onDelete && (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onDelete(initialCharacter.id)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#8c1d18] text-[#f9dedc] text-xs font-medium hover:bg-[#a6231d] transition-colors whitespace-nowrap"
                >
                  O‘chirishni tasdiqlash
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#1e1f20] text-[#c4c7c5] text-xs font-medium hover:bg-[#282a2c] transition-colors whitespace-nowrap"
                >
                  Bekor
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Personajni o'chirish"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9aa0a6] hover:text-[#f2b8b5] hover:bg-[#1e1f20] transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          )}
          <button
            type="submit"
            form="character-editor-form"
            disabled={saving}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#a8c7fa] text-[#062e6f] text-sm font-medium hover:bg-[#b8d2fb] disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Saqlanmoqda...' : 'Saqlash'}</span>
          </button>
        </div>
      </div>

      {/* Section Filter Bar */}
      <div className="border-b border-[#242629] px-4 sm:px-6 py-2.5 overflow-x-auto">
        <div className="flex items-center gap-1.5 max-w-4xl mx-auto">
          {(
            [
              { id: 'all', label: 'Hammasi' },
              { id: 'identity', label: 'Profil va Teglar' },
              { id: 'persona', label: 'Personality va Scenario' },
              { id: 'directives', label: 'Dialoglar va System Prompt' },
              { id: 'voice', label: 'Gapirish uslubi va Temp' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === tab.id
                  ? 'bg-[#282a2c] text-[#e3e3e3]'
                  : 'text-[#9aa0a6] hover:text-[#e3e3e3] hover:bg-[#1e1f20]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Form Body */}
      <form
        id="character-editor-form"
        onSubmit={handleSubmit}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 pb-24"
      >
        <div className="max-w-4xl mx-auto space-y-8">
          {errorMsg && (
            <div className="rounded-xl bg-[#3c1918] border border-[#8c1d18] px-4 py-3 text-sm text-[#f2b8b5]">
              {errorMsg}
            </div>
          )}

          {/* 1. Identity, Photo, Name, Bio, Tags */}
          {showIdentity && (
            <section className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-[#e3e3e3]">1. Personaj profili va teglari</h2>
                <p className="text-xs text-[#9aa0a6] mt-0.5">
                  Rasm, ism, qisqa bio (50 so‘z), birinchi salomlashish (300 so‘z) va teglar.
                </p>
              </div>

              {/* Photo + Name */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <div className="flex items-center gap-4">
                  <Avatar src={photo} name={name || 'P'} size="xl" />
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
                      <span>Rasm tanlash</span>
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
                  <label htmlFor="char-name" className="text-sm font-medium text-[#e3e3e3]">
                    Character Name <span className="text-[#a8c7fa]">*</span>
                  </label>
                  <input
                    id="char-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={120}
                    placeholder="Masalan: Amina"
                    required
                    className="w-full min-h-[44px] rounded-xl bg-[#1e1f20] border border-[#2c2e33] px-4 py-2.5 text-sm text-[#e3e3e3] placeholder-[#747775] focus:outline-none focus:border-[#a8c7fa]"
                  />
                </div>
              </div>

              {/* Bio (50 words) */}
              <WordCounterTextarea
                id="char-bio"
                label="Bio"
                hint="Personaj haqida qisqacha ta’rif (50 ta so‘zgacha)."
                value={bio}
                onChange={setBio}
                maxWords={WORD_LIMITS.bio}
                rows={3}
                placeholder="Sokin kutubxona saqlovchisi, kamgap va mehrli..."
              />

              {/* First Greeting (300 words) */}
              <WordCounterTextarea
                id="char-greeting"
                label="First Greeting message"
                hint="Yangi suhbat boshlanganda personaj yozadigan birinchi xabar (300 ta so‘zgacha)."
                value={firstGreeting}
                onChange={setFirstGreeting}
                maxWords={WORD_LIMITS.firstGreeting}
                rows={5}
                placeholder="*Yomg'irli oqshomda deraza yonida turib sizga qaradi...*"
              />

              {/* Character Tags */}
              <div className="space-y-2.5">
                <span className="block text-sm font-medium text-[#e3e3e3]">
                  Teglar (Character xususiyatlari)
                </span>
                <div className="flex flex-wrap gap-2">
                  {CHARACTER_TAGS.map((tag) => {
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
            </section>
          )}

          {section === 'all' && <hr className="border-[#242629]" />}

          {/* 2. Character Personality (5000 words) & Scenario (3000 words) */}
          {showPersona && (
            <section className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-[#e3e3e3]">2. Character Personality va Scenario</h2>
                <p className="text-xs text-[#9aa0a6] mt-0.5">
                  Bu bo‘limlardagi har bir detal Gemini xotirasida doimiy saqlanadi va roleplay davomida buzilmaydi.
                </p>
              </div>

              <WordCounterTextarea
                id="char-personality"
                label="Character personality"
                hint="Personajning ichki dunyosi, xarakteri, odatlari, sevgisi, chegaralari va o‘tmishi (5000 ta so‘zgacha)."
                value={personality}
                onChange={setPersonality}
                maxWords={WORD_LIMITS.personality}
                rows={10}
                placeholder="Personajning fe’l-atvori, hissiyotlari, foydalanuvchiga munosabati haqida batafsil yozing..."
              />

              <WordCounterTextarea
                id="char-scenario"
                label="Scenario"
                hint="Voqea joyi, vaqt, munosabatlar konteksti va sahna sharoiti (3000 ta so‘zgacha)."
                value={scenario}
                onChange={setScenario}
                maxWords={WORD_LIMITS.scenario}
                rows={7}
                placeholder="Hozirgi vaziyat, joylashuv va ikkingiz o‘rtangizdagi muhitni tasvirlang..."
              />
            </section>
          )}

          {section === 'all' && <hr className="border-[#242629]" />}

          {/* 3. Example Dialogues (4000 words) & System Prompt (4000 words) */}
          {showDirectives && (
            <section className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-[#e3e3e3]">
                  3. Example Dialogues va Qat’iy System Prompt
                </h2>
                <p className="text-xs text-[#9aa0a6] mt-0.5">
                  Gemini namunaviy dialoglar uslubiga va System Promptdagi har bir qoidaga 100% rioya qiladi.
                </p>
              </div>

              <WordCounterTextarea
                id="char-examples"
                label="Example dialogues"
                hint="Personaj qanday gapirishi va harakatlanishini ko‘rsatuvchi namuna suhbatlar (4000 ta so‘zgacha)."
                value={exampleDialogues}
                onChange={setExampleDialogues}
                maxWords={WORD_LIMITS.exampleDialogues}
                rows={8}
                placeholder={'User: Bugun biroz charchadim.\nCharacter: *Sizga yaqinroq o‘tirib, qo‘lingizni kaftiga oldi.* "Gapirib ber, hammasini tinglayman."'}
              />

              <WordCounterTextarea
                id="char-system-prompt"
                label="Gemini AI uchun qat'iy ko'rsatmalar (System Prompt)"
                hint="Hech qachon buzilmasligi kerak bo‘lgan eng oliy qoidalar va taqiqlar (4000 ta so‘zgacha)."
                value={systemPrompt}
                onChange={setSystemPrompt}
                maxWords={WORD_LIMITS.systemPrompt}
                rows={8}
                placeholder="1. Har doim obrazda qol. 2. Userning ismi va xarakterini eslab qol. 3. User o'rniga gapirma..."
              />
            </section>
          )}

          {section === 'all' && <hr className="border-[#242629]" />}

          {/* 4. Speaking Style, Tone, Temperature */}
          {showVoice && (
            <section className="space-y-6">
              <div>
                <h2 className="text-base font-semibold text-[#e3e3e3]">
                  4. Gapirish uslubi, Tone va Temperature
                </h2>
                <p className="text-xs text-[#9aa0a6] mt-0.5">
                  Ushbu sozlamalar Geminining roleplay o‘ynash uslubi, ohangi va ijodkorlik darajasini belgilaydi.
                </p>
              </div>

              {/* Speaking Style */}
              <div className="space-y-2.5">
                <label htmlFor="char-speaking-style" className="text-sm font-medium text-[#e3e3e3]">
                  Gapirish uslubi (Speaking Style)
                </label>
                <div className="flex flex-wrap gap-2">
                  {SPEAKING_STYLE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSpeakingStyle(preset)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs border transition-colors text-left ${
                        speakingStyle === preset
                          ? 'bg-[#282a2c] border-[#a8c7fa] text-[#e3e3e3]'
                          : 'bg-[#1e1f20] border-[#2c2e33] text-[#9aa0a6] hover:text-[#e3e3e3]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  id="char-speaking-style"
                  type="text"
                  value={speakingStyle}
                  onChange={(e) => setSpeakingStyle(e.target.value)}
                  maxLength={300}
                  placeholder="Yoki o‘zingizning gapirish uslubingizni yozing..."
                  className="w-full min-h-[44px] rounded-xl bg-[#1e1f20] border border-[#2c2e33] px-4 py-2.5 text-sm text-[#e3e3e3] placeholder-[#747775] focus:outline-none focus:border-[#a8c7fa]"
                />
              </div>

              {/* Tone */}
              <div className="space-y-2.5">
                <label htmlFor="char-tone" className="text-sm font-medium text-[#e3e3e3]">
                  Ohang (Tone)
                </label>
                <div className="flex flex-wrap gap-2">
                  {TONE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTone(preset)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs border transition-colors text-left ${
                        tone === preset
                          ? 'bg-[#282a2c] border-[#a8c7fa] text-[#e3e3e3]'
                          : 'bg-[#1e1f20] border-[#2c2e33] text-[#9aa0a6] hover:text-[#e3e3e3]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  id="char-tone"
                  type="text"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  maxLength={300}
                  placeholder="Yoki o‘zingizning ohangingizni yozing..."
                  className="w-full min-h-[44px] rounded-xl bg-[#1e1f20] border border-[#2c2e33] px-4 py-2.5 text-sm text-[#e3e3e3] placeholder-[#747775] focus:outline-none focus:border-[#a8c7fa]"
                />
              </div>

              {/* Temperature */}
              <div className="rounded-2xl bg-[#1e1f20] border border-[#2c2e33] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <label htmlFor="char-temp" className="text-sm font-medium text-[#e3e3e3]">
                      Temperature
                    </label>
                    <p className="text-xs text-[#9aa0a6] mt-0.5">
                      {getTempLabel(temperature)}
                    </p>
                  </div>
                  <span className="font-mono-tabular text-base font-semibold text-[#a8c7fa]">
                    {temperature.toFixed(2)}
                  </span>
                </div>
                <input
                  id="char-temp"
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full accent-[#a8c7fa] cursor-pointer h-2"
                />
                <div className="flex justify-between text-[11px] font-mono-tabular text-[#747775]">
                  <span>0.00 · Qat’iy</span>
                  <span>0.85 · Muvozanatli</span>
                  <span>2.00 · Ijodiy</span>
                </div>
              </div>
            </section>
          )}
        </div>
      </form>
    </div>
  );
}
