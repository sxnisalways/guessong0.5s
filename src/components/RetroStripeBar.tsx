import { RETRO_STRIPE_COLORS } from '../constants/gameConfig';

interface RetroStripeBarProps {
  className?: string;
}

export function RetroStripeBar({ className = '' }: RetroStripeBarProps) {
  return (
    <div
      className={`flex w-full h-3.5 overflow-hidden border-2 border-[#18181B] rounded-full shadow-[2px_2px_0_#18181B] ${className}`}
      aria-hidden="true"
    >
      {RETRO_STRIPE_COLORS.map((color) => (
        <span
          key={color}
          className="flex-1 h-full"
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}
