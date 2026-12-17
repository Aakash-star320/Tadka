import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tadka",
  description: "Every recipe has a story. Keep yours alive.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
