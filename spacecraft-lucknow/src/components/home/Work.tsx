"use client";

import { useRef } from "react";
import { motion } from "framer-motion";
import type { ShopProject } from "@/lib/shop";
import { SectionHeader } from "@/components/ui/SectionHeader";

/**
 * Proof of work: real projects added in the admin panel (Projects).
 * The section is hidden when there are none.
 */
export function Work({ projects }: { projects: ShopProject[] }) {
  const frame = useRef<HTMLDivElement>(null);
  if (!projects.length) return null;

  return (
    <section id="work" className="overflow-hidden py-24 lg:py-36">
      <div className="shell">
        <SectionHeader index="05" eyebrow="Proof of work" title="Spaces our *materials* shaped.">
          {projects.length > 1 ? "Drag to browse projects." : "A recent project."}
        </SectionHeader>
      </div>

      {/* Draggable row of project cards */}
      <div ref={frame} className="shell mt-14">
        <motion.ul
          drag="x"
          dragConstraints={frame}
          dragElastic={0.08}
          className="flex w-max cursor-grab gap-5 active:cursor-grabbing"
        >
          {projects.map((project, i) => (
            <motion.li
              key={project.id}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "0px 0px -10% 0px" }}
              transition={{ duration: 0.6, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="group relative w-[78vw] max-w-[380px] select-none sm:w-[340px]"
            >
              <div className="relative aspect-[4/5] overflow-hidden bg-beige">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={project.imageUrl}
                  alt={project.location ? `${project.title}, ${project.location}` : project.title}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-[1200ms] ease-luxe group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-transparent" />
                <div className="absolute inset-x-5 bottom-5 text-[#fff]">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#fff]/80">
                    {String(i + 1).padStart(2, "0")}
                    {project.location && ` · ${project.location}`}
                  </p>
                  <h3 className="display plain mt-2 text-[1.9rem] leading-tight !text-[#fff]">{project.title}</h3>
                  {project.description && <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-[#fff]/85">{project.description}</p>}
                </div>
              </div>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}
