import Image from "next/image";

/**
 * The mark is decorative beside the actual brand text or a named home link.
 * One SVG stays crisp at every size; never invert it for dark surfaces.
 */
export default function RecMark({ className = "", priority = false }: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src="/brand/rec-mark.svg"
      alt=""
      aria-hidden="true"
      data-rec-mark=""
      width={160}
      height={160}
      unoptimized
      priority={priority}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
