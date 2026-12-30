import { getSocialLinks } from "@/lib/shop";
import { site } from "@/lib/site";

const ring = "flex h-11 w-11 items-center justify-center rounded-full text-[#ffffff] shadow-[0_10px_30px_-8px_rgba(31,35,40,0.35)] transition-transform duration-300 hover:scale-110 sm:h-12 sm:w-12";

/**
 * Floating Facebook and Instagram buttons, stacked above the WhatsApp button.
 * The links are set in admin → Homepage photos; a button stays hidden until its link is saved.
 */
export async function SocialButtons() {
  const { facebook, instagram } = await getSocialLinks();
  if (!facebook && !instagram) return null;
  return (
    <div className="fixed bottom-[144px] right-[22px] z-40 flex flex-col gap-2.5 sm:bottom-[152px] sm:right-[32px]">
      {facebook && (
        <a href={facebook} target="_blank" rel="noopener noreferrer" aria-label={`${site.storeName} on Facebook`} className={`${ring} bg-[#1877F2]`}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 sm:h-6 sm:w-6" fill="currentColor">
            <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.87.25-1.46 1.5-1.46h1.55V4.47A20.6 20.6 0 0 0 14.3 4.3c-2.24 0-3.8 1.37-3.8 3.9v2.3H8v3h2.5V21h3Z" />
          </svg>
        </a>
      )}
      {instagram && (
        <a
          href={instagram}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${site.storeName} on Instagram`}
          className={`${ring} bg-[radial-gradient(circle_at_30%_107%,#fdf497_0%,#fdf497_5%,#fd5949_45%,#d6249f_60%,#285AEB_90%)]`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
            <circle cx="12" cy="12" r="3.8" />
            <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
          </svg>
        </a>
      )}
    </div>
  );
}
