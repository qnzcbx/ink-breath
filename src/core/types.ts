export type Theme = 'light' | 'dark';
export type Renderer = 'auto' | 'webgl' | 'canvas';
export type Quality = 'auto' | 'low' | 'medium' | 'high';
export type TextLayout = 'original' | 'top';
export type Motif = 'auto' | 'none' | 'mountain' | 'bamboo' | 'fish' | 'lotus' | 'rain' | 'lotus-fish';
/** 按优先级指定字体 family，未命中时继续使用现有回退。 */
export interface InkFonts {
  chinese?: readonly string[];
  latin?: readonly string[];
}
export interface InkEngineOptions {
  container: HTMLElement;
  theme?: Theme;
  renderer?: Renderer;
  quality?: Quality;
  interactive?: boolean;
  autoInk?: boolean;
  textLayout?: TextLayout;
  fonts?: InkFonts;
}
export interface EngineState {
  dark: boolean; auto: boolean; motif: boolean; vertical: boolean;
  density: number; flow: number; phrase: string; progress: number; opacity: number;
  createTime: number; motifCreateTime: number; textLayout: TextLayout; motifKind: string; liveText: string;
}
export type InkConfiguration = Partial<Pick<EngineState, 'auto' | 'motif' | 'vertical' | 'density' | 'flow' | 'textLayout'>>;
export interface InkStats {
  renderer: 'webgl' | 'canvas'; dimensions: number[]; phrase: string; motif: string;
  lotus: boolean; rain: boolean; progress: number; time: number; paused: boolean; destroyed: boolean;
}
export interface InkRenderer {
  resize(): void; clear(): void; dispose(): void;
  step(dt: number, time: number): void;
  addEventInk(x: number, y: number): void;
  addCloud(x: number, y: number, intensity?: number): void;
  disturbance(x: number, y: number, dx: number, dy: number, drag?: boolean): void;
}

export interface PondScene {
  active: boolean; hasLotus: boolean; hasRain: boolean; hasFish: boolean;
  leafArt: HTMLCanvasElement[]; flowerArt: HTMLCanvasElement;
  rings: unknown[]; drops: unknown[]; falling: unknown[];
  resize(): void; frame(now: number): void; setPhrase(phrase: string): void;
  hit(x: number, y: number, dx?: number, dy?: number): void;
}
export interface InkRuntime {
  W: number; H: number; dpr: number; state: EngineState;
  ctxGlyph: HTMLCanvasElement; ctxMotif: HTMLCanvasElement;
  glyphCtx: CanvasRenderingContext2D; motifCtx: CanvasRenderingContext2D;
  inkCanvas: HTMLCanvasElement; fallbackCanvas: HTMLCanvasElement; pondCanvas: HTMLCanvasElement;
  dirtyGlyph: boolean; dirtyMotif: boolean; glyphDirection: number;
  glyphRect: { x: number; y: number; w: number; h: number } | null;
  motifRect: { x: number; y: number; w: number; h: number } | null;
  fishLastPaint: number; fishPointer: { x: number; y: number; t: number };
  pondScene: PondScene | null; qualityScale: number; explicitMotif: boolean;
  animateMotif(now: number): void; setStatus(text: string): void;
}
