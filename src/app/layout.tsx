import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";
import { SehatProvider } from "@/context/SehatContext";
import { ThemeProvider } from "@/context/ThemeContext";

// Body: designed by the Braille Institute for maximum legibility, which suits
// older patients and caregivers reading dosage instructions.
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin"],
  display: "swap",
});

// Display: used sparingly for screen titles and the wordmark.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz"],
  display: "swap",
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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1210" },
  ],
};

// Applies the saved theme before first paint so dark-mode users never see a
// white flash on load.
const themeScript = `(function(){try{var t=localStorage.getItem("sehatscribe_theme");var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;if(d)document.documentElement.classList.add("dark");}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${atkinson.variable} ${bricolage.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex justify-center bg-sunken font-sans text-ink">
        <ThemeProvider>
          <SehatProvider>
            <div className="relative flex min-h-dvh w-full max-w-[430px] flex-col bg-canvas sm:border-x sm:border-line">
              {children}
            </div>
          </SehatProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
