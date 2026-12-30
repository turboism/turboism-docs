// Simplified Chinese display serif font; loaded only for zh routes.
import { Noto_Serif_SC } from "next/font/google";

export const chinese = Noto_Serif_SC({
  variable: "--font-violet-zh",
  weight: "400",
  preload: false,
  display: "swap",
});

export const zhFontVariable = chinese.variable;
