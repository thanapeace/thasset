/** Mode cookie: "light" | "dark" | "system" (default). */
export const THEME_COOKIE = "thasset_theme";
/** Palette cookie: "terra" (default) | "flora" | "aqua". */
export const PALETTE_COOKIE = "thasset_palette";

export const PALETTES = [
  { key: "terra", name: "Terra", note: "Heritage Burgundy" },
  { key: "flora", name: "Flora", note: "Earth & Olive" },
  { key: "aqua", name: "Aqua", note: "Chocolate & Teal" },
] as const;
export type Palette = (typeof PALETTES)[number]["key"];

export function parsePalette(v: string | undefined): Palette {
  return PALETTES.find((p) => p.key === v)?.key ?? "terra";
}

export const THEMES = ["light", "dark", "system"] as const;
export type ThemePref = (typeof THEMES)[number];


export function parseTheme(v: string | undefined): ThemePref {
  return (THEMES as readonly string[]).includes(v ?? "") ? (v as ThemePref) : "system";
}

/**
 * Runs in <head> before paint. In "system" mode it sets data-theme from prefers-color-scheme
 * and follows OS changes; explicit light/dark are already rendered by the server.
 */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)");function s(){if(d.dataset.themePref==="system")d.dataset.theme=m.matches?"dark":"light"}s();m.addEventListener("change",s)})()`;
