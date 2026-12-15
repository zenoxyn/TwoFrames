import React from 'react';
import { Heart } from 'lucide-react';

interface CuteToastProps {
  message: string | null;
}

export const CuteToast: React.FC<CuteToastProps> = ({ message }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-14 left-4 right-4 sm:top-auto sm:bottom-5 sm:left-auto sm:right-5 z-50 pointer-events-none max-w-[calc(100vw-2rem)]"
    >
      {message && (
        <div className="animate-toast-in max-w-full bg-white/95 backdrop-blur-sm border border-[#F4CED9] text-[#3F2E36] px-4 py-2.5 rounded-2xl sm:rounded-full shadow-[0_12px_28px_-14px_rgba(63,46,54,0.22)] flex items-center gap-2 text-xs sm:text-sm font-semibold">
          <Heart className="w-4 h-4 text-[#E97897] fill-[#FFC2D1] shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{message}</span>
        </div>
      )}
    </div>
  );
};
