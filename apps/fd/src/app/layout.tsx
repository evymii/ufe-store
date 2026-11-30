import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Oswald } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

// Mongolian Ө ө Ү ү live in the cyrillic-ext subset, so both families load it.
const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const oswald = Oswald({
  variable: "--font-oswald",
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["500", "600"],
});
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Northbridge Store — Official University Merchandise",
    template: "%s · Northbridge Store",
  },
  description:
    "Official university apparel, customisable in 3D with approved marks and your own lettering.",
};

// Browser UI colour = Figma color/bg/page (metadata cannot read CSS variables).
export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${oswald.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
