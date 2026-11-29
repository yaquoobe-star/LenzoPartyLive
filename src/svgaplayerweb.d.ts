declare module 'svgaplayerweb' {
  export interface SVGAVideoEntity {
    videoSize?: { width: number; height: number };
    FPS?: number;
    frames?: number;
  }

  export class Parser {
    constructor(element?: HTMLElement | string);
    load(
      url: string,
      completionBlock: (videoItem: SVGAVideoEntity) => void,
      failureBlock?: (error: Error) => void
    ): void;
  }

  export class Player {
    constructor(element?: HTMLElement | string);
    loops: number;
    clearsAfterStop: boolean;
    fillMode: 'Forward' | 'Backward';
    setContentMode(mode: 'Fill' | 'AspectFill' | 'AspectFit'): void;
    setVideoItem(videoItem: SVGAVideoEntity): void;
    startAnimation(reverse?: boolean): void;
    pauseAnimation(): void;
    stopAnimation(clear?: boolean): void;
    clear(): void;
    onFinished(callback: () => void): void;
    onFrame(callback: (frame: number) => void): void;
    onPercentage(callback: (percentage: number) => void): void;
  }

  const SVGA: {
    Parser: typeof Parser;
    Player: typeof Player;
  };
  export default SVGA;
}
