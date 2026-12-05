import { site, whatsappLink } from "@/lib/site";

/**
 * Floating WhatsApp button, always visible in the bottom-right corner on every
 * public page. One tap opens a chat with the shop's WhatsApp number.
 * The soft "pulse" is a cheap CSS animation and switches off for visitors who
 * prefer reduced motion.
 */
export function WhatsAppButton() {
  return (
    <a
      href={whatsappLink(`Hello ${site.fullName}, I am on ${site.storeName} (plymall.in) and would like some help.`)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat with ${site.fullName} on WhatsApp`}
      className="group fixed bottom-[76px] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-[#ffffff] shadow-[0_10px_30px_-8px_rgba(31,35,40,0.35)] transition-transform duration-300 hover:scale-110 sm:right-6 sm:h-16 sm:w-16"
    >
      <span aria-hidden="true" className="absolute inset-0 animate-ping rounded-full bg-[#25D366] opacity-30 [animation-duration:2.4s]" />
      <svg viewBox="0 0 32 32" aria-hidden="true" className="relative h-7 w-7 sm:h-8 sm:w-8" fill="currentColor">
        <path d="M16.04 3C9.4 3 4 8.4 4 15.04c0 2.12.55 4.19 1.6 6.02L4 28l7.12-1.56a12 12 0 0 0 4.92 1.06h.01C22.68 27.5 28 22.1 28 15.46 28 8.82 22.68 3 16.04 3Zm0 22.3h-.01a10 10 0 0 1-5.1-1.4l-.37-.22-4.22.93.9-4.11-.24-.38a9.96 9.96 0 0 1-1.53-5.08C5.47 9.6 10.2 5.2 16.04 5.2c5.6 0 9.76 4.54 9.76 10.26 0 5.5-4.4 9.84-9.76 9.84Zm5.48-7.37c-.3-.15-1.77-.87-2.05-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.95 1.17-.17.2-.35.22-.65.07-.3-.15-1.27-.47-2.42-1.49-.9-.8-1.5-1.78-1.67-2.08-.18-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.27.49 1.7.63.72.23 1.37.2 1.88.12.58-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35Z" />
      </svg>
    </a>
  );
}
