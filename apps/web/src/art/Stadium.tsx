import { useEffect, useRef, type ReactNode } from 'react';
import { drawStadium } from './drawStadium.ts';

interface Props {
  /** Whose ground it is. It wears their colour. */
  own: boolean;
  /** What the boards around the pitch say. */
  sign: string;
  className?: string;
  children: ReactNode;
}

export function Stadium({ own, sign, className = '', children }: Props) {
  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    // Kept here, because the observer can still call while the page is being taken apart.
    const ground = stage.current!;
    const paper = canvas.current!;
    let drawn = '';
    let current = true;

    function draw(again = false) {
      const { width, height } = ground.getBoundingClientRect();
      const size = `${width} ${height}`;
      // Nothing to draw on while the page has no layout.
      if (!width || !height || (size === drawn && !again)) return;
      drawn = size;
      const ratio = Math.min(2, window.devicePixelRatio);
      paper.width = width * ratio;
      paper.height = height * ratio;
      const g = paper.getContext('2d');
      if (!g) return;
      g.scale(ratio, ratio);
      drawStadium(g, width, height, { own, sign });
    }

    draw();
    // The boards carry text, so draw again once their font is there.
    void document.fonts?.load(`20px 'Dela Gothic One'`, sign).then(() => current && draw(true));
    const observer = 'ResizeObserver' in window ? new ResizeObserver(() => draw()) : undefined;
    observer?.observe(ground);
    return () => {
      current = false;
      observer?.disconnect();
    };
  }, [own, sign]);

  return (
    <section ref={stage} className={`stadium ${own ? 'own' : 'theirs'} ${className}`}>
      <canvas ref={canvas} aria-hidden="true" />
      {children}
    </section>
  );
}
