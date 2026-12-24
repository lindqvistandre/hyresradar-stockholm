import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import settings from "./config/settings.json" with { type: "json" };

export default defineConfig({
  // Relativa adresser, så att sidan fungerar oavsett vad repot heter.
  base: "./",
  plugins: [
    react(),
    {
      name: "dolj-for-sokmotorer",
      transformIndexHtml: () => (settings.private ? [{ tag: "meta", attrs: { name: "robots", content: "noindex, nofollow" }, injectTo: "head" }] : []),
    },
  ],
  define: {
    __REPO__: JSON.stringify(process.env.GITHUB_REPOSITORY ?? "lindqvistandre/hyresradar-stockholm"),
    // Vid `npm run dev` är sidan olåst, så att man slipper nyckel på sin egen dator.
    __LOCKED__: JSON.stringify(settings.private && process.env.NODE_ENV === "production"),
  },
});
