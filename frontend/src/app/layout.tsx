import type { Metadata, Viewport } from "next";
import { QueryProvider } from "@/providers/QueryProvider";
import { AuthProvider } from "@/providers/AuthProvider";
import { ThemeProvider } from "@/providers/ThemeProvider";
import { CookieConsentBanner } from "@/components/ui/CookieConsentBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "AltiSignal",
    template: "%s | AltiSignal",
  },
  description:
    "Global crowdsourced altitude-aware 4G/5G coverage and pre-flight mission intelligence for drone operations.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark light",
  themeColor: "#0A0E14",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#f6f5f1] font-sans text-[#111418] antialiased transition-colors duration-200 selection:bg-signalCyan/20 dark:bg-darkBg dark:text-slate-100">
        <ThemeProvider>
          <QueryProvider>
            <AuthProvider>
              {children}
              <CookieConsentBanner />
            </AuthProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
