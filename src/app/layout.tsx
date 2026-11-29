import type { Metadata, Viewport } from "next";
import { Onest, Unbounded, Dela_Gothic_One } from "next/font/google";
import AppRuntime from "@/components/AppRuntime";
import "./globals.css";

const onest = Onest({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600"],
  variable: "--font-onest",
  display: "swap",
});

const unbounded = Unbounded({
  subsets: ["latin", "cyrillic"],
  weight: ["500", "700"],
  variable: "--font-unbounded",
  display: "swap",
});

const delaGothicOne = Dela_Gothic_One({
  subsets: ["latin", "cyrillic"],
  weight: "400",
  variable: "--font-dela",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Like+",
  description: "Васины рабочие плюшки",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Like+",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e3eadb" },
    { media: "(prefers-color-scheme: dark)", color: "#121912" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ru"
      className={`${onest.variable} ${unbounded.variable} ${delaGothicOne.variable}`}
    >
      <body>
        <AppRuntime />
        {children}
      </body>
    </html>
  );
}
