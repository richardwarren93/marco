import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Fraunces, Caveat } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import AppMain from "@/components/layout/AppMain";
import AppChrome from "@/components/layout/AppChrome";
import Providers from "@/components/ui/Providers";
import { CREAM } from "@/lib/theme";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

// Warm humanist display serif — the brand voice for headlines. Self-hosted by
// next/font so it loads inside the Capacitor remote-URL WebView too.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

// The handwriting. `--font-hand` prefers the system faces Marco has always
// used (Marker Felt, Bradley Hand); this is what every device that doesn't
// have them gets instead of a generic `cursive`, which on Android is a
// clumsy serif.
const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: CREAM,
};

export const metadata: Metadata = {
  title: "Marco - Save & Plan Recipes",
  description: "Save recipes from Instagram and TikTok, manage your pantry, and plan meals with AI.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Marco",
  },
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/marco-icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/marco-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Cream on <html> paints the canvas itself: with viewport-fit=cover the
    // iOS WebView extends under the home indicator, and any strip the body
    // doesn't cover (there, or in a rubber-band overscroll) showed up white.
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} ${caveat.variable} bg-[var(--cream)]`}>
      <body className="font-sans antialiased bg-[var(--cream)] text-[var(--ink)] h-full flex flex-col overscroll-none">
        {/* Prevent pinch-to-zoom and visual-viewport scroll on iOS PWA */}
        <Script id="prevent-zoom" strategy="afterInteractive">{`
          document.addEventListener('gesturestart', function(e) { if (!location.pathname.startsWith('/connect')) e.preventDefault(); }, { passive: false });
          document.addEventListener('gesturechange', function(e) { if (!location.pathname.startsWith('/connect')) e.preventDefault(); }, { passive: false });
          document.addEventListener('touchmove', function(e) { if (!location.pathname.startsWith('/connect') && e.touches.length > 1) e.preventDefault(); }, { passive: false });
          // Never call window.scrollTo() inside visualViewport 'scroll' while the
          // keyboard is open — on iOS 18 WKWebView/Safari that fights WebKit's
          // caret positioning and makes the whole screen drift/jump while typing.
          // Instead, ONLY reset residual iOS viewport offset after the keyboard
          // actually closes and focus leaves text inputs.
          (function() {
            var isTextEl = function(el) {
              if (!el) return false;
              var tag = el.tagName;
              return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
            };
            var resetIfDismissed = function() {
              if (isTextEl(document.activeElement)) return;
              var vv = window.visualViewport;
              if (vv && vv.height < window.innerHeight * 0.85) return;
              if (window.scrollX !== 0 || window.scrollY !== 0 || (vv && (vv.offsetTop !== 0 || vv.offsetLeft !== 0))) {
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
              }
            };
            var dismissTimer = null;
            document.addEventListener('focusout', function(e) {
              if (!isTextEl(e.target)) return;
              clearTimeout(dismissTimer);
              dismissTimer = setTimeout(resetIfDismissed, 120);
            });
            if (window.visualViewport) {
              var kbOpen = false;
              window.visualViewport.addEventListener('resize', function() {
                var nowOpen = window.visualViewport.height < window.innerHeight * 0.82;
                if (kbOpen && !nowOpen) {
                  clearTimeout(dismissTimer);
                  dismissTimer = setTimeout(resetIfDismissed, 80);
                }
                kbOpen = nowOpen;
              });
            }
          })();
          // Flag the document when running inside the Capacitor native shell so
          // CSS can pick up safe-area insets (display-mode: standalone doesn't
          // match in Capacitor WebView — see globals.css :root rule).
          if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) {
            document.documentElement.classList.add('capacitor-native');
          }
        `}</Script>
<Providers>
        <AppMain>{children}</AppMain>
        <AppChrome />
</Providers>
      </body>
    </html>
  );
}
