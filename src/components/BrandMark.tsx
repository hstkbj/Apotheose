export const DEFAULT_LOGO_PATH = '/assets/aistudio/image_44020808.png';

interface BrandMarkProps {
  className?: string;
  size?: number;
  src?: string;
  alt?: string;
}

export function BrandMark({
  className = '',
  size = 36,
  src,
  alt = 'Logo SpiritGrowth',
}: BrandMarkProps) {
  const logoSrc = src && src.trim() ? src : DEFAULT_LOGO_PATH;

  return (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center rounded-full bg-white ring-1 ring-[#D8B66E]/45 overflow-hidden shrink-0 ${className}`}
    >
      <img
        src={logoSrc}
        alt={alt}
        className="w-full h-full object-contain p-[6%]"
        referrerPolicy="no-referrer"
      />
    </span>
  );
}
