import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three"],
          firebase: ["firebase/app", "firebase/auth", "firebase/database"]
        }
      }
    }
  }
});
