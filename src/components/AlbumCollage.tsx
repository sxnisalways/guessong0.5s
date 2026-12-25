import { Disc3 } from 'lucide-react';
import { RETRO_STRIPE_COLORS } from '../constants/gameConfig';
import type { AlbumCoverItem } from '../types/game';

interface AlbumCollageProps {
  covers: readonly AlbumCoverItem[];
  artistLabel: string;
  isLoading?: boolean;
}

const CARD_ANGLES = [-9, -4, 0, 5, 10];
const CARD_OFFSETS_Y = [10, 2, -6, 2, 12];

export function AlbumCollage({ covers, artistLabel, isLoading = false }: AlbumCollageProps) {
  if (covers.length === 0) {
    return (
      <div
        className="flex items-center justify-center gap-3 py-3 px-2 overflow-hidden"
        aria-label="ปกอัลบั้มตัวอย่าง"
      >
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="w-20 h-20 sm:w-24 sm:h-24 rounded-[12px] border-[2.5px] border-[#18181B] shadow-[3px_3px_0_#18181B] flex items-center justify-center shrink-0"
            style={{
              backgroundColor: RETRO_STRIPE_COLORS[idx * 2],
              transform: `rotate(${(idx - 1) * 8}deg)`,
            }}
          >
            <Disc3
              className={`w-10 h-10 text-[#FFF8E7] ${isLoading ? 'animate-spin' : ''}`}
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className="flex items-center justify-center py-4 px-2 overflow-hidden"
      data-testid="album-collage"
    >
      <div className="flex items-center justify-center max-w-full">
        {covers.slice(0, 5).map((cover, idx) => {
          const angle = CARD_ANGLES[idx] ?? 0;
          const offsetY = CARD_OFFSETS_Y[idx] ?? 0;
          const isCenter = idx === Math.floor(Math.min(covers.length, 5) / 2);
          return (
            <div
              key={cover.key}
              className={`nb-float relative rounded-[12px] overflow-hidden border-[2.5px] border-[#18181B] shadow-[3px_3px_0_#18181B] bg-white shrink-0 ${
                idx === 0 ? '' : '-ml-5 sm:-ml-4'
              } ${isCenter ? 'w-20 h-20 sm:w-28 sm:h-28 z-20' : 'w-16 h-16 sm:w-24 sm:h-24 z-10'}`}
              style={{
                transform: `translateY(${offsetY}px) rotate(${angle}deg)`,
                animationDelay: `${idx * 0.35}s`,
              }}
              title={cover.album}
            >
              <img
                src={cover.artworkUrl}
                alt={`ปกอัลบั้ม ${cover.album} - ${artistLabel}`}
                className="w-full h-full object-cover"
                loading="eager"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
