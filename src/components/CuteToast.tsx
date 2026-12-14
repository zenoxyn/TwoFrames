import React from 'react';
import { Heart } from 'lucide-react';

interface CuteToastProps {
  message: string | null;
}

export const CuteToast: React.FC<CuteToastProps> = ({ message }) => {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 pointer-events-none animate-toast-in"
    >
      <div className="bg-white/95 backdrop-blur-sm border border-[#F4CED9] text-[#3F2E36] px-4 py-2.5 rounded-full shadow-[0_12px_28px_-14px_rgba(63,46,54,0.22)] flex items-center gap-2 text-xs sm:text-sm font-semibold">
        <Heart className="w-4 h-4 text-[#E97897] fill-[#FFC2D1] shrink-0" />
        <span>{message}</span>
      </div>
    </div>
  );
};
