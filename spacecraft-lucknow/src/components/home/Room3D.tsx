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

// Materials (gradients stand in for light and texture)
const oak =
  "linear-gradient(135deg,rgba(255,255,255,.28) 0%,rgba(255,255,255,0) 35%,rgba(255,240,220,.18) 60%,rgba(0,0,0,.06) 100%)," +
  "repeating-linear-gradient(90deg,transparent 0 1.22em,rgba(90,60,30,.25) 1.22em 1.25em)," +
  "repeating-linear-gradient(0deg,transparent 0 3.1em,rgba(90,60,30,.18) 3.1em 3.13em)," +
  "repeating-linear-gradient(90deg,#c8a47a 0 .3em,#c39e73 .3em .55em,#cdab83 .55em .9em,#c5a077 .9em 1.25em)";
const wallBack = // light pool from the floor lamp + soft corner shadow
  "radial-gradient(60% 55% at 18% 30%,rgba(255,236,200,.55),transparent 70%)," +
  "linear-gradient(0deg,rgba(0,0,0,.10),transparent 18%),linear-gradient(90deg,rgba(0,0,0,.08),transparent 10%),#f3f2ef";
const wallLeft = // daylight from the window
  "radial-gradient(45% 60% at 55% 45%,rgba(235,245,255,.7),transparent 75%)," +
  "linear-gradient(0deg,rgba(0,0,0,.12),transparent 18%),linear-gradient(270deg,rgba(0,0,0,.10),transparent 12%),#eeedea";
const flute =
  "linear-gradient(180deg,rgba(255,230,190,.25),transparent 40%,rgba(0,0,0,.12))," +
  "repeating-linear-gradient(90deg,#6e5038 0 .1em,#a17a54 .1em .22em,#c8a077 .22em .32em,#b08760 .32em .4em,#83613f .4em .46em)";
const marble =
  "linear-gradient(135deg,rgba(255,255,255,.7),transparent 45%)," +
  "linear-gradient(125deg,transparent 40%,rgba(140,146,154,.35) 41%,transparent 42.5%),linear-gradient(60deg,transparent 62%,rgba(140,146,154,.25) 63%,transparent 64%),#f1f1ef";
const fabric = "linear-gradient(160deg,#a9aeb4,#8d939a)";
const fabricDark = "linear-gradient(160deg,#959ba2,#7d838a)";
const walnut = "linear-gradient(90deg,#4b3424,#6a4a33 30%,#5a3e2b 70%,#4b3424)";
const unitFront =
  "linear-gradient(90deg,transparent 33%,#1c1a18 33.2% 33.6%,transparent 33.8% 66.3%,#1c1a18 66.5% 66.9%,transparent 67.1%)," +
  "linear-gradient(0deg,transparent 45%,#cdb7a0 45% 52%,transparent 52%)," + walnut;
const screen = "linear-gradient(125deg,#3a414a 0%,#111417 35%,#0b0d0f 60%,#262b31 100%)";
const glass = "linear-gradient(180deg,#d9ebf6 0%,#eef6fb 55%,#cfe3d4 56%,#b9d3bf 100%)";
const linen = "repeating-linear-gradient(90deg,#efebe4 0 .35em,#e4dfd6 .35em .5em)";
const rug =
  "linear-gradient(135deg,rgba(255,255,255,.35),transparent 60%)," +
  "linear-gradient(#ecebe8,#ecebe8) padding-box,repeating-linear-gradient(45deg,#cfccc6 0 .2em,#e3e1dc .2em .4em)";
const art = "linear-gradient(135deg,#d9c7ae 0 30%,#8f9aa3 30% 55%,#3f4a54 55% 70%,#e9e3d8 70%)";
const shadow = "radial-gradient(closest-side,rgba(20,20,22,.38),rgba(20,20,22,.12) 65%,transparent)";
const leaf = "radial-gradient(circle at 35% 30%,#8fb07f,#5d7f52 55%,#3f5c38)";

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
              {/* floor slab + walls (thick and cut, like an architect's model) */}
              <Box x={-4} y={-4} z={-5} w={104} d={104} h={5} c="#e7e8ea" f={{ top: oak }} />
              <Box x={0} y={-4} z={0} w={100} d={4} h={62} c="#dcdee1" f={{ front: wallBack, top: "#f7f7f8" }} />
              <Box x={-4} y={-4} z={0} w={4} d={104} h={62} c="#dcdee1" f={{ right: wallLeft, top: "#f7f7f8" }} />
              {/* skirting */}
              <Box x={0} y={0} z={0} w={100} d={0.6} h={2.4} c="#e9e8e5" />
              <Box x={0} y={0} z={0} w={0.6} d={100} h={2.4} c="#e9e8e5" />

              {/* window with curtains (left wall) */}
              <Box x={0} y={46} z={20} w={0.8} d={26} h={32} c="#2a2e33" f={{ right: glass }} />
              <Box x={0} y={58.6} z={20} w={1.4} d={0.8} h={32} c="#2a2e33" />
              <Box x={0} y={46} z={35.6} w={1.4} d={26} h={0.8} c="#2a2e33" />
              <Box x={0.6} y={40} z={2} w={2.2} d={6} h={54} c="#e9e4db" f={{ right: linen }} />
              <Box x={0.6} y={72} z={2} w={2.2} d={6} h={54} c="#e9e4db" f={{ right: linen }} />

              {/* framed art above the sofa */}
              <Box x={0} y={14} z={30} w={1} d={20} h={14} c="#22262a" f={{ right: art }} />

              {/* fluted wall panel, floating TV unit, TV and decor (back wall) */}
              <Box x={34} y={0} z={0} w={52} d={1.6} h={62} c="#a07a55" f={{ front: flute }} />
              <Box x={39} y={2} z={0.2} w={42} d={12} h={0.1} c="transparent" hide={["front", "back", "left", "right"]} f={{ top: shadow }} />
              <Box x={40} y={1.6} z={7} w={40} d={9} h={8} c="#5a3e2b" f={{ top: walnut, front: unitFront }} />
              <Box x={48} y={1.6} z={26} w={24} d={1} h={15} c="#0d0f11" f={{ front: screen }} />
              <Box x={43} y={4} z={15} w={6} d={4} h={1.4} c="#e7e2d8" />
              <Box x={43.5} y={4.5} z={16.4} w={5} d={3} h={1.2} c="#4a5a6a" />
              <Box x={73} y={4} z={15} w={3} d={3} h={7} c="#d8d4cc" f={{ top: "#cfc9bf" }} />

              {/* rug, sofa, coffee table */}
              <Box x={22} y={28} z={0.05} w={42} d={46} h={0.6} c="#dedcd8" f={{ top: rug }} />
              <Box x={2} y={26} z={0.7} w={24} d={52} h={0.1} c="transparent" hide={["front", "back", "left", "right"]} f={{ top: shadow }} />
              {/* sofa legs, base, seat cushions, back cushions, arms */}
              {[[4, 29], [19, 29], [4, 70], [19, 70]].map(([lx, ly]) => (
                <Box key={`${lx}-${ly}`} x={lx} y={ly} z={0} w={1.4} d={1.4} h={2.5} c="#3a2a1e" />
              ))}
              <Box x={3} y={28} z={2.5} w={19} d={44} h={5} c="#8c9299" f={{ top: fabricDark }} />
              <Box x={8.5} y={31} z={7.5} w={13} d={18.5} h={3.2} c="#a3a9af" f={{ top: fabric }} />
              <Box x={8.5} y={50.5} z={7.5} w={13} d={18.5} h={3.2} c="#a3a9af" f={{ top: fabric }} />
              <Box x={3} y={31} z={7.5} w={5.5} d={18.5} h={12} c="#979da4" f={{ top: fabric }} />
              <Box x={3} y={50.5} z={7.5} w={5.5} d={18.5} h={12} c="#979da4" f={{ top: fabric }} />
              <Box x={3} y={27} z={2.5} w={19} d={4} h={10} c="#858b92" f={{ top: fabric }} />
              <Box x={3} y={69} z={2.5} w={19} d={4} h={10} c="#858b92" f={{ top: fabric }} />
              <Box x={9} y={35} z={10.7} w={5} d={7} h={6} c="#e7e1d6" />
              <Box x={9} y={58} z={10.7} w={5} d={7} h={6} c="#3f4a54" />
              {/* coffee table: marble top on a slim dark base */}
              <Box x={31} y={40} z={0.7} w={20} d={22} h={0.1} c="transparent" hide={["front", "back", "left", "right"]} f={{ top: shadow }} />
              <Box x={35} y={44} z={0.6} w={10} d={12} h={4} c="#24272b" />
              <Box x={31.5} y={40.5} z={4.6} w={17} d={19} h={1.3} c="#e9e9e6" f={{ top: marble }} />
              <Box x={37} y={45} z={5.9} w={4} d={4} h={2.6} c="#c6a46f" f={{ top: "#d9bd8c" }} />

              {/* floor lamp with warm shade */}
              <Box x={5} y={6} z={0.2} w={9} d={9} h={0.1} c="transparent" hide={["front", "back", "left", "right"]} f={{ top: shadow }} />
              <Box x={6.5} y={7.5} z={0} w={5} d={5} h={0.8} c="#202326" />
              <Box x={8.5} y={9.5} z={0.8} w={1} d={1} h={34} c="#202326" />
              <Box x={4.5} y={5.5} z={33} w={9} d={9} h={9} c="#f4ead6" f={{ top: "#fff6e2", front: "linear-gradient(180deg,#fff3dc,#f0dfbd)", right: "linear-gradient(180deg,#fbeed6,#e9d4ae)" }} />

              {/* plant */}
              <Box x={85} y={7} z={0.2} w={11} d={11} h={0.1} c="transparent" hide={["front", "back", "left", "right"]} f={{ top: shadow }} />
              <Box x={87} y={9} z={0} w={7} d={7} h={9} c="#d9d6d0" f={{ front: "linear-gradient(180deg,#e6e3dd,#cfcbc4)" }} />
              <Box x={85.5} y={7.5} z={9} w={10} d={10} h={8} c="#5d7f52" f={{ top: leaf, front: leaf, right: leaf }} />
              <Box x={87} y={9} z={17} w={7} d={7} h={7} c="#6b8d5f" f={{ top: leaf, front: leaf, right: leaf }} />
              <Box x={88.5} y={10.5} z={24} w={4} d={4} h={5} c="#7a9c6c" f={{ top: leaf, front: leaf, right: leaf }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
