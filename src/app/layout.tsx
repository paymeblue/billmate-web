import type { Metadata } from "next";
import localFont from "next/font/local";
import { BlueToaster } from "@/components/blue-toaster";
import "./globals.css";

const avenir = localFont({
  src: "./fonts/Avenir Next.ttf",
  display: "swap",
  variable: "--font-avenir",
});

const grotesque = localFont({
  src: [
    {
      path: "./fonts/BasisGrotesqueArabicPro-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/BasisGrotesqueArabicPro-Medium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "./fonts/BasisGrotesqueArabicPro-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  display: "swap",
  variable: "--font-grotesque",
});

export const metadata: Metadata = {
  title: "Blue U-Mate Web",
  description:
    "Blue U-Mate Web electricity purchase flow with meter validation, local token storage, and realtime kWh estimates.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${avenir.variable} ${grotesque.variable} h-full scroll-smooth antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <BlueToaster />
      </body>
    </html>
  );
}
