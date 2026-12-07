interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

/**
 * Custom architectural Startup Builder emblem inspired by Indian geometric arch (Jharokha/Lotus)
 * framing rising modular venture blocks in Marigold Yellow, Lotus Pink, and Leaf Green.
 * Zero stars, zero sparkles, zero flames.
 */
export function BrandLogo({
  size = 'md',
  showWordmark = true,
  className = '',
}: BrandLogoProps) {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textSize =
    size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-lg' : 'text-[15px]';

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        {/* Crisp Ivory-White Emblem Frame */}
        <rect
          x="1"
          y="1"
          width="38"
          height="38"
          rx="9"
          fill="#FFFFFF"
          stroke="#E7E5E0"
          strokeWidth="1.5"
        />

        {/* Architectural Indian Lotus-Arch Canopy */}
        <path
          d="M8 30V18.5C8 12.8 14.2 9.5 20 6.5C25.8 9.5 32 12.8 32 18.5V30"
          stroke="#1C1917"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Rising Modular Startup Foundation Blocks (Yellow -> Pink -> Light Green) */}
        <rect x="11.5" y="23.5" width="4.5" height="6.5" rx="1" fill="#EAB308" />
        <rect x="17.75" y="18" width="4.5" height="12" rx="1" fill="#DB2777" />
        <rect x="24" y="13.5" width="4.5" height="16.5" rx="1" fill="#16A34A" />

        {/* Grounded Plinth Bar */}
        <line
          x1="8.5"
          y1="31.5"
          x2="31.5"
          y2="31.5"
          stroke="#CA8A04"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>

      {showWordmark && (
        <span
          className={`${textSize} font-bold tracking-tight text-stone-900 whitespace-nowrap`}
        >
          Startup Builder
        </span>
      )}
    </span>
  );
}
