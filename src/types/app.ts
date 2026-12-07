export type ThemeId = 'telemetry' | 'atelier' | 'neutral';
export type ColorMode = 'light' | 'dark';
export type Language = 'en' | 'ar';
export type Direction = 'ltr' | 'rtl';

export interface ThemeMeta {
  id: ThemeId;
  nameKey: string;
  descriptionKey: string;
  previewBg: string;
  previewSurface: string;
  previewAccent: string;
}
