import { Download, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="min-h-[44px] w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-[#a8c7fa] bg-[#1e1f20] border border-[#2c2e33] hover:bg-[#282a2c] transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Ilovani o‘rnatish</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[44px] w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-[#c4c7c5] bg-[#1e1f20] border border-[#2c2e33] hover:bg-[#282a2c] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Ekranga qo‘shish</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#1e1f20] border border-[#2c2e33] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#e3e3e3]">iOS / Safari uchun o‘rnatish</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Yopish"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#9aa0a6] hover:bg-[#282a2c]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-[#c4c7c5] leading-relaxed">
                1. Safari pastki panelidagi <strong>Share</strong> tugmasini bosing.
                <br />
                2. Pastga surib <strong>Add to Home Screen</strong> bandini tanlang.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[44px] w-full rounded-xl bg-[#a8c7fa] text-[#062e6f] text-sm font-medium hover:bg-[#b8d2fb] transition-colors"
              >
                Tushunarli
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
