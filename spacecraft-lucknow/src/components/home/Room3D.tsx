"use client";

import { useRef, type CSSProperties } from "react";

/**
 * A small 3D "dollhouse" room built with CSS 3D (no WebGL, light on phones).
 * It sways gently on its own; on a phone you can drag sideways to turn it.
 *
 * Units: the floor is 100 × 100, walls are 62 high. 1 unit = 0.1em, and the
 * font-size is set from the box width, so the model scales with its card.
 */

type Faces = Partial<Record<"top" | "front" | "back" | "left" | "right", string>>;
type BoxProps = { x: number; y: number; z: number; w: number; d: number; h: number; c: string; f?: Faces; hide?: (keyof Faces)[] };

const u = (n: number) => `${n / 10}em`;
// Light comes from the top-front-right: each side gets a different shade.
const shade = { top: 0, front: 0.07, right: 0.18, left: 0.26, back: 0.3 };
const paint = (bg: string, side: keyof typeof shade) =>
  shade[side] ? `linear-gradient(rgba(10,12,14,${shade[side]}),rgba(10,12,14,${shade[side]})),${bg}` : bg;

function Box({ x, y, z, w, d, h, c, f = {}, hide = [] }: BoxProps) {
  const face = (side: keyof Faces, style: CSSProperties) =>
    hide.includes(side) ? null : (
      <div key={side} className="absolute [backface-visibility:visible]" style={{ ...style, background: paint(f[side] ?? c, side) }} />
    );
  return (
    <div className="absolute [transform-style:preserve-3d]" style={{ left: u(x), top: u(y), width: u(w), height: u(d), transform: `translateZ(${u(z)})` }}>
      {face("top", { inset: 0, transform: `translateZ(${u(h)})` })}
      {face("back", { left: 0, top: 0, width: u(w), height: u(h), transformOrigin: "top", transform: "rotateX(90deg)" })}
      {face("front", { left: 0, top: u(d), width: u(w), height: u(h), transformOrigin: "top", transform: "rotateX(90deg)" })}
      {face("left", { left: 0, top: 0, width: u(h), height: u(d), transformOrigin: "left", transform: "rotateY(-90deg)" })}
      {face("right", { left: u(w), top: 0, width: u(h), height: u(d), transformOrigin: "left", transform: "rotateY(-90deg)" })}
    </div>
  );
}

// Materials
const oak = "repeating-linear-gradient(90deg,#c9a77f 0 0.62em,#bf9b70 0.62em 0.64em,#d2b38c 0.64em 1.26em,#c29f76 1.26em 1.28em)";
const flute = "repeating-linear-gradient(90deg,#8a6a4b 0 0.16em,#b48f68 0.16em 0.3em,#d1ae86 0.3em 0.38em,#9c7a57 0.38em 0.44em)";
const wall = "linear-gradient(180deg,#f7f7f6,#ebecec)";
const marble =
  "linear-gradient(125deg,transparent 40%,rgba(150,156,164,.35) 41%,transparent 43%),linear-gradient(60deg,transparent 62%,rgba(150,156,164,.25) 63%,transparent 64.5%),#f4f4f2";
const fabric = "linear-gradient(180deg,#9aa0a7,#8a9097)";
const graphite = "linear-gradient(180deg,#3a3f45,#2a2e33)";
const glass = "linear-gradient(160deg,#eef6fb 0%,#cfe0ea 45%,#e9f1f6 46%,#bcd2df 100%)";

export function Room3D({ className = "" }: { className?: string }) {
  const turn = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; base: number } | null>(null);

  // Drag sideways to turn the room (vertical swipes still scroll the page).
  function down(e: React.PointerEvent) {
    const el = turn.current;
    if (!el) return;
    const now = Number(el.dataset.angle ?? 0);
    drag.current = { x: e.clientX, base: now };
    el.style.animationPlayState = "paused";
  }
  function move(e: React.PointerEvent) {
    const el = turn.current;
    if (!el || !drag.current) return;
    const a = Math.max(-38, Math.min(38, drag.current.base + (e.clientX - drag.current.x) * 0.35));
    el.dataset.angle = String(a);
    el.style.animation = "none";
    el.style.transform = `rotateZ(${a}deg)`;
  }
  function up() {
    drag.current = null;
  }

  return (
    <div
      className={`relative select-none overflow-hidden [container-type:inline-size] ${className}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={up}
      style={{ touchAction: "pan-y" }}
      aria-label="3D model of a furnished living room"
      role="img"
    >
      {/* soft studio backdrop */}
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_15%,#ffffff_0%,#eef0f2_55%,#dfe2e6_100%)]" />
      <div aria-hidden="true" className="absolute inset-x-[12%] bottom-[9%] h-[16%] rounded-[50%] bg-[radial-gradient(closest-side,rgba(21,23,26,0.28),transparent)]" />

      <div aria-hidden="true" className="relative mx-auto aspect-[16/10] w-full text-[calc(100cqw/21)] [perspective:30em]">
        <div className="absolute left-1/2 top-[60%] h-0 w-0 [transform-style:preserve-3d]" style={{ transform: "rotateX(58deg)" }}>
          <div ref={turn} className="room-sway absolute [transform-style:preserve-3d]">
            <div className="absolute [transform-style:preserve-3d]" style={{ transform: "rotateZ(45deg) translate(-5em,-5em)" }}>
              {/* floor slab + walls (thick, like an architect's model) */}
              <Box x={-4} y={-4} z={-5} w={104} d={104} h={5} c="#e4e6e9" f={{ top: oak }} />
              <Box x={0} y={-4} z={0} w={100} d={4} h={62} c="#d9dcdf" f={{ front: wall }} />
              <Box x={-4} y={-4} z={0} w={4} d={104} h={62} c="#d9dcdf" f={{ right: wall }} />

              {/* window in the left wall */}
              <Box x={0} y={44} z={24} w={1} d={30} h={28} c="#2a2e33" f={{ right: glass }} />
              <Box x={0} y={58.5} z={24} w={1.6} d={1} h={28} c="#2a2e33" />

              {/* fluted wall panel + floating TV unit + TV on the back wall */}
              <Box x={34} y={0} z={0} w={52} d={1.6} h={62} c="#b48f68" f={{ front: flute }} />
              <Box x={40} y={1.6} z={8} w={40} d={9} h={8} c="#2f3338" f={{ top: graphite, front: "linear-gradient(90deg,#33373c,#2a2e33 50%,#33373c)" }} />
              <Box x={47} y={1.6} z={27} w={26} d={1.2} h={16} c="#111315" f={{ front: "linear-gradient(135deg,#2b3036,#0e1012 60%,#1c2024)" }} />

              {/* rug, sofa, coffee table */}
              <Box x={22} y={30} z={0} w={40} d={42} h={0.5} c="#d6d9dc" f={{ top: "linear-gradient(135deg,#e3e5e8,#cfd3d7)" }} />
              <Box x={3} y={30} z={0} w={20} d={42} h={9} c="#8e949b" f={{ top: fabric }} />
              <Box x={3} y={30} z={9} w={6} d={42} h={10} c="#8e949b" />
              <Box x={3} y={27} z={0} w={20} d={4} h={14} c="#80868d" />
              <Box x={3} y={71} z={0} w={20} d={4} h={14} c="#80868d" />
              <Box x={10} y={36} z={9} w={6} d={7} h={6} c="#c9ced3" />
              <Box x={10} y={58} z={9} w={6} d={7} h={6} c="#3f454b" />
              <Box x={34} y={42} z={0} w={12} d={14} h={4.5} c="#2f3338" />
              <Box x={31} y={39} z={4.5} w={18} d={20} h={1.4} c="#e8e8e6" f={{ top: marble }} />

              {/* floor lamp + plant */}
              <Box x={6} y={7} z={0} w={6} d={6} h={1} c="#2a2e33" />
              <Box x={8.4} y={9.4} z={1} w={1.2} d={1.2} h={36} c="#2a2e33" />
              <Box x={4} y={5} z={34} w={10} d={10} h={9} c="#f2efe8" f={{ top: "#fffdf6" }} />
              <Box x={86} y={8} z={0} w={8} d={8} h={9} c="#e9e9e7" />
              <Box x={84.5} y={6.5} z={9} w={11} d={11} h={15} c="#5f7d5a" f={{ top: "radial-gradient(circle at 40% 40%,#86a27f,#557050)" }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
