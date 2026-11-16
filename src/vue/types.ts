import type { Theme, Motif, Renderer, Quality, TextLayout } from '../main';
export interface InkSceneProps {
  text?: string;
  motif?: Motif;
  theme?: Theme;
  renderer?: Renderer;
  quality?: Quality;
  interactive?: boolean;
  autoInk?: boolean;
  active?: boolean;
  textLayout?: TextLayout;
}
export interface InkSceneHandle {
  clear(): void;
  dropInk(x?: number, y?: number): void;
}
