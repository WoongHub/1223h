import type { MetadataRoute } from "next";

/** 홈 화면에 추가했을 때의 이름과 아이콘. 아이폰은 이렇게 추가해야 알림을 받을 수 있다. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "헛걸음",
    short_name: "헛걸음",
    description: "한 명이 헛걸음하면, 나머지는 안 해도 되는 지도",
    lang: "ko",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1450C8",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
