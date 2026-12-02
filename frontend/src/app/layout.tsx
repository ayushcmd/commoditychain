import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE_ORIGIN,pageMetadata } from "@/lib/seo";
import { Sidebar } from "@/components/Sidebar";

export const metadata: Metadata = {
  metadataBase:new URL(SITE_ORIGIN),
  ...pageMetadata("/"),
  icons: {
    icon: [{ url: "/logo.svg", type: "image/svg+xml", sizes: "any" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/site.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#0C0C0C",
  colorScheme: "dark light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <body>
        <a className="skip-link" href="#main-content">Skip to page content</a>
        <div className="app-shell">
          <Sidebar />
          <div id="main-content" className="app-main" tabIndex={-1}>
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
