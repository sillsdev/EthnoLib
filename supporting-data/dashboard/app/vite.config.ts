import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative asset URLs, so the built dist/ works both at the root of the Vercel
  // site and when it is opened from any directory on disk.
  base: "./",
});
