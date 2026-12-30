import type { ReactNode } from "react";
import "./globals.css";
import "@/brand/brand.css";
import "@/brand/typography.css";
import "@/brand/fonts-latin";
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
