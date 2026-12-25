import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Cấu hình Vite cho Tauri: cổng cố định 1420 để Tauri biết chỗ mở khi chạy dev.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  // Test chỉ kiểm tra phần tính toán, không cần trình duyệt.
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
  build: { outDir: "dist", target: "es2022", chunkSizeWarningLimit: 1500 },
});
