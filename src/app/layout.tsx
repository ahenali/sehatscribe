import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { SehatProvider } from "@/context/SehatContext";
import { ThemeProvider } from "@/context/ThemeContext";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["500", "600"],
});

export const metadata: Metadata = {
  title: "SehatScribe — AI-Powered Prescription Manager",
  description:
    "Bilingual Urdu/English clinic intake and prescription-to-schedule assistant for Pakistani clinics and families.",
  manifest: "/manifest.json",
  icons: {
    icon: "/brand/favicon.svg",
    apple: "/brand/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SehatScribe",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0B7F73",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full font-sans flex justify-center bg-[#E8EFED] dark:bg-[#0C1512] transition-colors duration-300">
        <ThemeProvider>
          <SehatProvider>
            <div className="w-full max-w-[430px] min-h-dvh bg-[#F5F8F7] dark:bg-[#121D19] text-[#12312B] dark:text-[#F3F8F5] flex flex-col relative shadow-[0_0_50px_rgba(18,49,43,0.09)] dark:shadow-[0_0_50px_rgba(0,0,0,0.45)] transition-colors duration-300">
              {children}
            </div>
          </SehatProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
