import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quantro · by Team ReconX",
  description: "Every trading strategy has a best-before date. Quantro prints it, then throttles the bot before the losses do the talking.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
