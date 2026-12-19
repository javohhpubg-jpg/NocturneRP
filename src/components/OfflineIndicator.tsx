import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#282a2c] border border-[#44474e] px-3 py-2 text-xs font-medium text-[#e3e3e3] shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#f2b8b5] shrink-0" />
      <span>Oflayn rejim — saqlangan ma’lumotlar ko‘rsatilmoqda</span>
    </div>
  );
}
