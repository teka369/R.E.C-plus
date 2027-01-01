/** Complete brand signature. The display lettering echoes the original
 * R · E · C / EDUCATION seal while keeping the name searchable and accessible. */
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
      className={`inline-flex shrink-0 flex-col items-center font-bold leading-none ${signature ? "gap-2" : "gap-1"} ${className}`}
    >
      <span className="sr-only">R.E.C Education</span>
      <span aria-hidden="true" className={signature ? "text-[2.5rem] tracking-[0.08em]" : "text-[1.125rem] tracking-[0.06em]"}>
        R·E·C
      </span>
      <span aria-hidden="true" className={signature ? "text-xs tracking-[0.31em]" : "text-[9px] tracking-[0.14em]"}>
        EDUCATION
      </span>
    </span>
  );
}
