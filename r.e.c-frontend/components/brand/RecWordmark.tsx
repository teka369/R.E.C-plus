import styles from "./RecWordmark.module.css";

/** The approved Bitácora wordmark as real, accessible text, using only the
 * required glyphs from the original Fraunces and Manrope typefaces. */
export default function RecWordmark({
  size = "compact",
  className = "",
}: {
  size?: "compact" | "signature";
  className?: string;
}) {
  const signature = size === "signature";
  return (
    <span
      data-rec-wordmark=""
      className={`inline-flex shrink-0 flex-col items-center leading-none ${signature ? "gap-2" : "gap-1"} ${className}`}
    >
      <span className="sr-only">R.E.C Education</span>
      <span aria-hidden="true" className={`${styles.display} ${signature ? "text-[2.25rem]" : "text-[1.125rem]"}`}>
        R·E·C
      </span>
      <span aria-hidden="true" className={`${styles.education} ${signature ? "text-xs" : "text-[9px]"}`}>
        EDUCATION
      </span>
    </span>
  );
}
