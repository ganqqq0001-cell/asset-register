import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "智慧財產清冊",
  description: "設備清冊、AI 拍照建檔、智慧查詢與設備異動登記。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-Hant-TW"><body>{children}</body></html>;
}
