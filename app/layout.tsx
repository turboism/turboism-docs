import type { ReactNode } from "react";
import "./globals.css";
import "@/brand/brand.css";
import "@/brand/typography.css";
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
