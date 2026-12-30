// Japanese display serif font; loaded only for ja routes.
import { Noto_Serif_JP } from "next/font/google";

export const japanese = Noto_Serif_JP({
  variable: "--font-violet-ja",
  weight: "400",
  preload: false,
  display: "swap",
});

export const jaFontVariable = japanese.variable;
