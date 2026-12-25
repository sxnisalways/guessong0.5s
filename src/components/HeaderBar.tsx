import { Home, Volume2, VolumeX } from 'lucide-react';

interface HeaderBarProps {
  isMuted: boolean;
  onToggleMute: () => void;
  showHomeButton: boolean;
  onGoHome: () => void;
}

export function HeaderBar({
  isMuted,
  onToggleMute,
  showHomeButton,
  onGoHome,
}: HeaderBarProps) {
  return (
    <header className="w-full max-w-3xl mx-auto px-4 pt-4 pb-2 flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={onGoHome}
        className="nb-btn bg-[#FFD43B] px-3.5 min-h-[44px] flex items-center gap-2 font-display font-extrabold text-sm sm:text-base tracking-tight"
        aria-label="กลับหน้าแรก ทายเพลง 0.5 วิ"
      >
        <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#E53935] border-2 border-[#18181B] text-[#FFF8E7] text-xs font-black">
          .5
        </span>
        <span>ทายเพลง 0.5 วิ</span>
      </button>

      <div className="flex items-center gap-2">
        {showHomeButton && (
          <button
            type="button"
            onClick={onGoHome}
            className="nb-btn bg-white px-3 min-h-[44px] flex items-center gap-1.5 font-semibold text-sm"
            aria-label="กลับหน้าแรก"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">หน้าแรก</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          className={`nb-btn px-3 min-h-[44px] min-w-[44px] flex items-center justify-center gap-1.5 font-semibold text-sm ${
            isMuted ? 'bg-[#E4E4E7]' : 'bg-white'
          }`}
          aria-label={isMuted ? 'เปิดเสียงเอฟเฟกต์' : 'ปิดเสียงเอฟเฟกต์'}
          aria-pressed={isMuted}
          title={isMuted ? 'เปิดเสียงเอฟเฟกต์' : 'ปิดเสียงเอฟเฟกต์'}
        >
          {isMuted ? (
            <VolumeX className="w-5 h-5 text-[#18181B]" />
          ) : (
            <Volume2 className="w-5 h-5 text-[#18181B]" />
          )}
          <span className="hidden sm:inline text-xs">
            {isMuted ? 'ปิดเสียง' : 'เปิดเสียง'}
          </span>
        </button>
      </div>
    </header>
  );
}
