import type { Metadata } from "next";
import "./globals.css";
import { siteMetadata } from "@/lib/metadata";
import { viewport } from "./viewport";
import { Analytics } from "@/components/Analytics";

export const metadata: Metadata = siteMetadata;
export { viewport };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body>
        <Analytics />
        {children}
      </body>
    </html>
  );
}
