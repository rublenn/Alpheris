import { Suspense, ViewTransition } from "react";
import { Header } from "@/components/layout/Header";
import { getNavMenu } from "@/lib/shop";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { Marquee } from "@/components/home/Marquee";
import { Footer } from "@/components/layout/Footer";
import { CartProvider } from "@/components/shop/CartProvider";
import { WhatsAppButton } from "@/components/layout/WhatsAppButton";
import { SocialButtons } from "@/components/layout/SocialButtons";
import { SiteDesignOffer } from "@/components/home/DesignOffer";

/** The public website: header, footer, cart. (The admin panel has its own layout.) */
export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const menu = await getNavMenu();
  return (
    <div className="flex min-h-screen flex-col pb-[58px]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <CartProvider>
        <MotionProvider>
          <Header menu={menu} />
          <main id="main" className="relative z-10 flex-1">
            <ViewTransition name="page">{children}</ViewTransition>
          </main>
          <Footer />
          <Marquee />
          <WhatsAppButton />
          <Suspense fallback={null}>
            <SocialButtons />
          </Suspense>
          <Suspense fallback={null}>
            <SiteDesignOffer />
          </Suspense>
        </MotionProvider>
      </CartProvider>
    </div>
  );
}
