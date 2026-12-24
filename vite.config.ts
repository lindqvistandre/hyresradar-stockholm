import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Relativa adresser, så att sidan fungerar oavsett vad repot heter.
  base: "./",
  plugins: [react()],
  define: {
    __REPO__: JSON.stringify(process.env.GITHUB_REPOSITORY ?? "lindqvistandre/hyresradar-stockholm"),
  },
});
