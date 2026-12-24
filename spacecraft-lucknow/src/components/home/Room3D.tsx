"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A rendered 3D model of a living room (made in three.js, rendered ahead of
 * time into 13 views so phones only download light images).
 *  - The middle view loads first.
 *  - Once the card is on screen, the other views load quietly, then the model
 *    turns once to show it is 3D.
 *  - Drag sideways (finger or mouse) to turn it; vertical swipes still scroll.
 */

const FRAMES = 13;
const MIDDLE = 6;
const src = (i: number) => `/renders/living-room-${String(i).padStart(2, "0")}.webp`;

export function Room3D({ className = "" }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState(MIDDLE);
  const [all, setAll] = useState(false);
  const drag = useRef<{ x: number; start: number } | null>(null);
  const touched = useRef(false);

  // Load the other views when the card comes into view.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        io.disconnect();
        setAll(true);
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // One slow turn (middle → left → right → middle) to show it is 3D.
  useEffect(() => {
    if (!all || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const path = [
      ...Array.from({ length: MIDDLE }, (_, i) => MIDDLE - 1 - i),
      ...Array.from({ length: FRAMES - 1 }, (_, i) => i + 1),
      ...Array.from({ length: FRAMES - 1 - MIDDLE }, (_, i) => FRAMES - 2 - i),
    ];
    let step = 0;
    const start = window.setTimeout(function tick() {
      if (touched.current || step >= path.length) return;
      setFrame(path[step++]);
      timer = window.setTimeout(tick, 140);
    }, 1400);
    let timer = start;
    return () => window.clearTimeout(timer);
  }, [all]);

  function down(e: React.PointerEvent) {
    touched.current = true;
    setAll(true);
    drag.current = { x: e.clientX, start: frame };
  }
  function move(e: React.PointerEvent) {
    if (!drag.current) return;
    const step = Math.round((e.clientX - drag.current.x) / 22);
    setFrame(Math.max(0, Math.min(FRAMES - 1, drag.current.start - step)));
  }
  const up = () => (drag.current = null);

  return (
    <div
      ref={box}
      className={`relative cursor-grab select-none overflow-hidden bg-[#eef0f2] active:cursor-grabbing ${className}`}
      style={{ touchAction: "pan-y" }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={up}
      role="img"
      aria-label="Rendered 3D model of a furnished living room"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src(MIDDLE)} alt="" width={1200} height={860} fetchPriority="high" draggable={false} className="block h-auto w-full" />
      {all &&
        Array.from({ length: FRAMES }, (_, i) =>
          i === MIDDLE ? null : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={i}
              src={src(i)}
              alt=""
              width={1200}
              height={860}
              loading="eager"
              decoding="async"
              draggable={false}
              className={`absolute inset-0 h-full w-full ${i === frame ? "opacity-100" : "opacity-0"}`}
            />
          ),
        )}
    </div>
  );
}
