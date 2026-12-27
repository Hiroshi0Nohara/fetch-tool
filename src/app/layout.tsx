import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Source Reliquary — Primary Source Recovery",
  description: "Recover, verify, inspect, and export a tiered catalog of research and engineering artifacts with byte-level provenance and honest unresolved states.",
  applicationName: "Source Reliquary",
  keywords: ["primary sources", "research recovery", "provenance", "arXiv", "IACR", "Tor", "Zenodo"],
};

export const viewport: Viewport = {
  themeColor: "#11150f",
  colorScheme: "dark light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
