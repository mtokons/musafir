import type { Metadata } from "next";
import "./globals.css";
import "./experience.css";
import "./admin-center.css";
import { AppProvider } from "../context";
import { SpeedInsights } from "@vercel/speed-insights/next";

export const metadata: Metadata = {
  title: "Musafir Cafe, Hamburg | মুসাফির ক্যাফে, হামবুর্গ",
  description:
    "A non-commercial community table for halal, home-cooked Bengali and Asian food in Hamburg.",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn">
      <body className="min-h-screen antialiased">
        <AppProvider>{children}</AppProvider>
        <SpeedInsights />
      </body>
    </html>
  );
}
