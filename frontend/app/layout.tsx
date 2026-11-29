import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import { AppProviders } from "@/lib/app-context";
import "./globals.css";

// Self-hosted (OFL, app/fonts/OFL.txt): no font request leaves this origin (ux.md UX-025).
const fraunces = localFont({
  src: "./fonts/fraunces-latin-wght-normal.woff2", weight: "100 900", variable: "--font-fraunces", display: "swap",
  fallback: ["Georgia", "serif"],
});

export const metadata: Metadata = {
  title: { default: "Peers & Circles", template: "%s · Peers & Circles" },
  description: "Turn the people you met into ongoing peers and circles, on your own terms. Demo with synthetic data.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#24402f" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-palette="C" className={fraunces.variable}>
      <body className="flex min-h-dvh flex-col antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2">
          Skip to content
        </a>
        {/* NFR-009 / UX-012: on every screen, at every width. */}
        <p className="bg-base-1 px-4 py-1 text-center text-meta text-on-base-1">
          <strong className="font-semibold">Demo · synthetic data.</strong> No real people or contact details.
        </p>
        <AppProviders>
          <Suspense>{children}</Suspense>
        </AppProviders>
      </body>
    </html>
  );
}
