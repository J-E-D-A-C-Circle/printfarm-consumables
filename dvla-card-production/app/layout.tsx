import type { Metadata } from "next";
import "./globals.css";
import { InactivityGuard } from "@/components/auth/inactivity-guard";

export const metadata: Metadata = {
  title: "DVLA License Card Production (LCP)",
  description: "DVLA IT Cluster — Driver's License Card Production, Station Batches & Dispatch Tracking",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="font-sans">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased min-h-screen bg-slate-50 text-slate-900">
        <InactivityGuard />
        {children}
      </body>
    </html>
  );
}
