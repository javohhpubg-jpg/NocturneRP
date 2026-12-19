import { AlertCircle } from 'lucide-react';
import { countWords } from '../types';

interface WordCounterTextareaProps {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  maxWords: number;
  rows?: number;
  placeholder?: string;
  required?: boolean;
}

export function WordCounterTextarea({
  id,
  label,
  hint,
  value,
  onChange,
  maxWords,
  rows = 6,
  placeholder,
  required,
}: WordCounterTextareaProps) {
  const wordCount = countWords(value);
  const isOverLimit = wordCount > maxWords;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-[#e3e3e3]">
          {label}
          {required && <span className="text-[#a8c7fa] ml-1">*</span>}
        </label>
        <span
          className={`font-mono-tabular text-xs flex items-center gap-1.5 ${
            isOverLimit ? 'text-[#f2b8b5]' : 'text-[#9aa0a6]'
          }`}
        >
          {isOverLimit && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
          <span>
            {wordCount.toLocaleString()} / {maxWords.toLocaleString()} so‘z
            {isOverLimit ? ' (limitdan oshdi)' : ''}
          </span>
        </span>
      </div>

      {hint && <p className="text-xs text-[#9aa0a6] leading-relaxed">{hint}</p>}

      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        className={`w-full rounded-xl bg-[#1e1f20] px-4 py-3 text-sm text-[#e3e3e3] placeholder-[#747775] leading-relaxed focus:outline-none focus:ring-2 transition-colors resize-y ${
          isOverLimit
            ? 'border border-[#f2b8b5] focus:ring-[#f2b8b5]/40'
            : 'border border-[#2c2e33] focus:border-[#a8c7fa] focus:ring-[#a8c7fa]/20'
        }`}
      />
    </div>
  );
}
