import { defineConfig } from "vite";

// Dùng đường dẫn tương đối để bản build chạy được cả ở gốc domain lẫn GitHub Pages /mot-troi-mot-vuc/
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1200,
  },
});
