// Shared build-time Latin and monospace typography; every site serves its own font assets.
import { Geist, Geist_Mono, Tinos } from "next/font/google";

export const sans = Geist({ variable: "--font-sans", subsets: ["latin"], display: "swap" });
// Keep the monospace font available without preloading it on every page.
export const mono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});
export const latin = Tinos({
  variable: "--font-violet-latin",
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
});

export const latinFontVariables = `${sans.variable} ${mono.variable} ${latin.variable}`;
