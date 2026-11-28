import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BreatheShift — Urban Air Quality & Household Routine Optimizer",
  description:
    "Don't just monitor the air. Redesign your day around it. Constraint-aware household routine optimization, exposure modeling, and grounded Gemini guidance.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#1b4332] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
