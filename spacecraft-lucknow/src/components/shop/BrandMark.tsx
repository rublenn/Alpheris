/** A brand's logo in a white tile; its initials until a logo is uploaded in admin. */
export function BrandMark({ name, logoUrl, size = "md" }: { name: string; logoUrl: string | null; size?: "md" | "lg" }) {
  const initials = name
    .replace(/\(.*?\)/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const box = size === "lg" ? "h-20 w-24 sm:h-24 sm:w-28 p-2.5" : "h-12 w-14 p-1.5";
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-white shadow-[0_1px_2px_rgba(7,7,8,0.06)] ${box}`}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={`${name} logo`} loading="lazy" className="h-full w-full object-contain" />
      ) : (
        <span aria-hidden="true" className={`metal-text font-display italic ${size === "lg" ? "text-[1.9rem]" : "text-[1.05rem]"}`}>
          {initials}
        </span>
      )}
    </span>
  );
}
