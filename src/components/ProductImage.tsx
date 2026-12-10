import { useState } from "react";
import { Image as ImageIcon } from "lucide-react";

export function ProductImage({
  src,
  alt,
  className = "",
  loading = "lazy",
}: {
  src: string | null;
  alt: string;
  className?: string;
  loading?: "eager" | "lazy";
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasImage = Boolean(src) && failedSrc !== src;

  return (
    <div className={`relative overflow-hidden bg-[#eee9dc] ${className}`}>
      {hasImage ? (
        <img
          src={src ?? undefined}
          alt={alt}
          className="h-full w-full object-cover"
          loading={loading}
          decoding="async"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center text-[#8a8678]">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#d9d2c2] bg-[#f8f6f0] text-vino/60">
            <ImageIcon size={21} strokeWidth={1.5} />
          </span>
          <span className="font-editorial text-base font-semibold text-[#625b4f]">{alt}</span>
          <span className="text-[10px] uppercase tracking-[0.16em]">Selección ELIÓN</span>
        </div>
      )}
    </div>
  );
}
