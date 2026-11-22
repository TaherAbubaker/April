import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/nunito";
import "@fontsource/pixelify-sans/400.css";
import "@fontsource/pixelify-sans/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "April", template: "%s · April" },
  description: "A private little world for two.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#fff7ea",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full font-sans text-ink">{children}</body>
    </html>
  );
}
