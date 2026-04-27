import type { Metadata } from "next";
import { Inter, Outfit } from "next/font/google";
import { auth } from "@/auth";
import Providers from "@/components/Providers";
import "./globals.css";

const inter = Inter({ 
  subsets: ["latin"], 
  variable: "--font-sans",
  display: 'swap',
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-display",
  display: 'swap',
  weight: ['400', '600', '700', '800', '900'],
});

export const metadata: Metadata = {
  title: "DIGIREPUB SUPERART — AI 超级设计引擎",
  description: "DIGIREPUB SUPERART：下一代 AI 驱动的语义级设计代理平台，支持精准标记编辑与生产级画布",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // auth() 已在 auth.ts 内 wrap 防御(stale cookie / secret 不匹配时返回 null)
  const session = await auth();

  return (
    <html lang="zh-CN" className={`${inter.variable} ${outfit.variable}`} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <Providers session={session}>
          {children}
        </Providers>
      </body>
    </html>
  );
}