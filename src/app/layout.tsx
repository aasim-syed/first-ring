import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { Motion } from "@/components/motion";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const serif = Newsreader({ variable: "--font-serif-display", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "First Ring: AI callers that train 911 dispatchers",
  description:
    "Start a shift and your phone rings with AI callers in crisis. Their panic reacts to how you speak. Built on Twilio ConversationRelay.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable} ${serif.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Motion>{children}</Motion>
        <Toaster theme="dark" position="top-center" />
      </body>
    </html>
  );
}
