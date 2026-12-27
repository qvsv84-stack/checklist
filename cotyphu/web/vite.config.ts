import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const target = process.env.API ?? "http://127.0.0.1:8080";
export default defineConfig({
  plugins: [react()],
  build: { rollupOptions: { input: ["index.html", "tienlen/index.html"] } },
  server: { proxy: { "/api": { target }, "/ws": { target, ws: true }, "/tienlen/api": { target }, "/tienlen/ws": { target, ws: true } } },
});
