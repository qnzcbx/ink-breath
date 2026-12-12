import type { BambooOptions, InkFonts, Theme, Motif, Renderer, Quality, TextLayout } from '../main';
export interface InkSceneProps {
  text?: string;
  bamboo?: BambooOptions;
  motif?: Motif;
  theme?: Theme;
  renderer?: Renderer;
  quality?: Quality;
  interactive?: boolean;
  autoInk?: boolean;
  active?: boolean;
  textLayout?: TextLayout;
  fonts?: InkFonts;
}
export interface InkSceneHandle {
  clear(): void;
  dropInk(x?: number, y?: number): void;
}
