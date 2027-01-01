import Image from "next/image";

/** Decorative symbol next to a named home link or brand name.
 * At 24–32px use the purpose-built micro mark; both have a visible
 * warm rim on light and dark surfaces, with no theme inversion. */
export default function RecMark({
  className = "",
  priority = false,
  compact = false,
}: {
  className?: string;
  priority?: boolean;
  compact?: boolean;
}) {
  return (
    <Image
      src={compact ? "/brand/rec-favicon.svg" : "/brand/rec-mark.svg"}
      alt=""
      aria-hidden="true"
      data-rec-mark=""
      width={compact ? 64 : 240}
      height={compact ? 64 : 240}
      unoptimized
      priority={priority}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
