import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { VoiceDock } from "@/components/VoiceDock";
import { SITE_NAME } from "@/lib/mock-data";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${SITE_NAME} — Voice-First Jobs & Career Guidance`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Search verified government, private, IT, banking, healthcare, engineering, and internship jobs using natural voice or classic filters—plus original career guides and exam resources.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-slate-50 text-slate-900 antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to main content
        </a>
        <SiteHeader />
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <VoiceDock />
      </body>
    </html>
  );
}
