import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "헛걸음 · 세종대학교",
  description: "한 명이 헛걸음하면, 나머지는 안 해도 되는 지도",
};

export const viewport: Viewport = { themeColor: "#1450C8" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <div className="app">{children}</div>
      </body>
    </html>
  );
}
