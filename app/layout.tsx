import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  const metadataBase = new URL(`${protocol}://${host}`);
  const imageUrl = new URL("/og.webp", metadataBase).toString();

  return {
    metadataBase,
    title: "折界 · Recursive Fold",
    description: "推动方块，进入方块，在层层折叠的空间里把能量送回锚点。",
    openGraph: {
      title: "折界 · Recursive Fold",
      description: "把世界推进世界。原创递归空间解谜游戏。",
      images: [{ url: imageUrl, width: 1732, height: 909, alt: "折界游戏预览" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "折界 · Recursive Fold",
      description: "把世界推进世界。原创递归空间解谜游戏。",
      images: [imageUrl],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
