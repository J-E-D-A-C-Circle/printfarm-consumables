import type { Metadata } from "next";
import { ReactNode } from "react";
import "./globals.css";
import { InactivityGuard } from "@/components/auth/inactivity-guard";

export const metadata: Metadata = {
  title: "DVLA IT Helpdesk & Ticketing System",
  description: "Internal IT Support, Incident Tracking & SLA Management for DVLA Ghana.",
  icons: {
    icon: [{ url: "/oop.png", type: "image/png" }],
    shortcut: ["/oop.png"],
    apple: ["/oop.png"],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="icon" href="/oop.png" type="image/png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
        <InactivityGuard />
      </body>
    </html>
  );
}
