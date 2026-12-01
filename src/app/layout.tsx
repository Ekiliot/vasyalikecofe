import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import AppRuntime from "@/components/AppRuntime";
import "./globals.css";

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
  other: {
    "mobile-web-app-capable": "yes",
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
    <html lang="ru">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600&family=Unbounded:wght@500;700&family=Dela+Gothic+One&display=swap"
        />
      </head>
      <body>
        <AppRuntime />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
