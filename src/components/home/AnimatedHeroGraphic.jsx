import React, { useRef, useState } from "react";
import { motion, useInView, useMotionValue, useSpring, useTransform } from "framer-motion";

export default function AnimatedHeroGraphic() {
  const containerRef = useRef(null);
  const isInView = useInView(containerRef, { amount: 0.05 });
  const [isHovered, setIsHovered] = useState(false);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const smoothX = useSpring(mouseX, { stiffness: 45, damping: 20 });
  const smoothY = useSpring(mouseY, { stiffness: 45, damping: 20 });

  const parallaxRotateX = useTransform(smoothY, [-1, 1], [14, -14]);
  const parallaxRotateY = useTransform(smoothX, [-1, 1], [-14, 14]);

  const handleMouseMove = (e) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mouseX.set(x);
    mouseY.set(y);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
    setIsHovered(false);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={handleMouseLeave}
      className="w-full h-full relative flex items-center justify-center bg-transparent group select-none"
      style={{ perspective: "2000px" }}
    >
      {/* Background Radial Glow (no expensive CSS blur filter) */}
      <motion.div
        animate={
          isInView
            ? {
                scale: [1, 1.18, 1],
                opacity: [0.6, 0.95, 0.6],
              }
            : { scale: 1, opacity: 0.6 }
        }
        transition={isInView ? { duration: 7, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
        className="absolute w-[30rem] h-[30rem] rounded-full pointer-events-none will-change-transform"
        style={{
          background: "radial-gradient(circle, rgba(0, 0, 0, 0.08) 0%, rgba(0, 0, 0, 0) 68%)",
        }}
      />

      {/* Main 3D Container with Continuous Auto-Rotation */}
      <motion.div
        animate={
          isInView
            ? {
                rotateX: [6, -6, 6],
                rotateY: [-10, 10, -10],
                rotateZ: [-2, 2, -2],
                y: [-10, 10, -10],
              }
            : { rotateX: 0, rotateY: 0, rotateZ: 0, y: 0 }
        }
        transition={
          isInView
            ? {
                duration: 6,
                repeat: Infinity,
                ease: "easeInOut",
              }
            : { duration: 0.2 }
        }
        style={{ transformStyle: "preserve-3d" }}
        className="relative w-72 h-72 lg:w-[28rem] lg:h-[28rem] flex items-center justify-center pointer-events-none will-change-transform"
      >
        {/* Dynamic Parallax Wrapper Layer */}
        <motion.div
          style={{
            rotateX: parallaxRotateX,
            rotateY: parallaxRotateY,
            transformStyle: "preserve-3d",
          }}
          className="relative w-full h-full flex items-center justify-center will-change-transform"
        >
          {/* Card 1: Bottom Layer (Mobile App / Code Stack) */}
          <motion.div
            animate={
              isHovered
                ? { z: -120, x: -90, y: 75, rotateZ: -10 }
                : isInView
                  ? {
                      z: [-70, -45, -70],
                      x: [-50, -30, -50],
                      y: [35, 55, 35],
                      rotateZ: [-16, -11, -16],
                    }
                  : { z: -60, x: -40, y: 45, rotateZ: -14 }
            }
            transition={
              isHovered
                ? { type: "spring", stiffness: 60, damping: 15 }
                : isInView
                  ? { duration: 5, repeat: Infinity, ease: "easeInOut", delay: 0.2 }
                  : { duration: 0.2 }
            }
            className="absolute w-56 h-72 lg:w-64 lg:h-80 bg-white/85 rounded-2xl border border-white/80 shadow-[0_20px_40px_rgba(0,0,0,0.06)] p-5 flex flex-col gap-4 will-change-transform"
            style={{ transformStyle: "preserve-3d" }}
          >
            <div className="flex justify-between items-center mb-2">
              <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-outline-variant/20">
                <div className="w-2.5 h-2.5 rounded-full bg-primary/70"></div>
              </div>
              <div className="h-2 w-12 bg-outline/30 rounded-full"></div>
            </div>
            <div className="flex-1 bg-white/60 rounded-xl border border-white/60 p-3 flex flex-col gap-3">
              <div className="h-24 w-full bg-outline-variant/30 rounded-lg overflow-hidden relative">
                {isInView && (
                  <motion.div
                    animate={{ x: ["-100%", "200%"] }}
                    transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut", repeatDelay: 1 }}
                    className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/40 to-transparent skew-x-12"
                  />
                )}
              </div>
              <div className="h-8 w-full bg-primary/20 rounded-lg"></div>
              <div className="h-8 w-full bg-secondary/15 rounded-lg"></div>
            </div>
          </motion.div>

          {/* Card 2: Middle Layer (Web Dashboard - Main Centerpiece) */}
          <motion.div
            animate={
              isInView
                ? {
                    z: 0,
                    x: 0,
                    y: [-6, 6, -6],
                    rotateZ: [0, 1, 0, -1, 0],
                  }
                : { z: 0, x: 0, y: 0, rotateZ: 0 }
            }
            transition={
              isInView
                ? {
                    duration: 5.5,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }
                : { duration: 0.2 }
            }
            className="absolute z-10 w-72 h-64 lg:w-96 lg:h-80 bg-white/95 rounded-2xl border border-white shadow-[0_30px_60px_rgba(0,0,0,0.08),inset_0_1px_1px_rgba(255,255,255,1)] p-6 flex flex-col justify-between will-change-transform"
            style={{ transformStyle: "preserve-3d" }}
          >
            {/* Header */}
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center shadow-[0_10px_20px_rgba(0,0,0,0.15)]">
                <span className="material-symbols-outlined text-[24px] text-on-primary">public</span>
              </div>
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/2 bg-primary/80 rounded-full"></div>
                <div className="h-2 w-1/3 bg-secondary/40 rounded-full"></div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="text-[10px] font-mono font-semibold text-neutral-500">LIVE</span>
              </div>
            </div>

            {/* Dashboard Chart with GPU-composited scaleY bars */}
            <div className="flex-1 w-full bg-surface-bright/80 rounded-xl border border-white/70 p-4 pt-8 flex items-end gap-3 overflow-hidden relative">
              <div className="absolute top-3 left-4 text-[10px] font-label-caps tracking-widest text-secondary font-semibold">METRICS</div>
              <motion.div
                animate={isInView ? { scaleY: [0.4, 0.75, 0.35, 0.7, 0.4] } : { scaleY: 0.55 }}
                transition={isInView ? { duration: 4, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
                style={{ originY: 1 }}
                className="flex-1 h-full bg-outline/40 rounded-t-md will-change-transform"
              />
              <motion.div
                animate={isInView ? { scaleY: [0.6, 0.35, 0.8, 0.45, 0.6] } : { scaleY: 0.5 }}
                transition={isInView ? { duration: 4, repeat: Infinity, ease: "easeInOut", delay: 0.4 } : { duration: 0.2 }}
                style={{ originY: 1 }}
                className="flex-1 h-full bg-outline/50 rounded-t-md will-change-transform"
              />
              <motion.div
                animate={isInView ? { scaleY: [0.75, 0.5, 0.9, 0.6, 0.75] } : { scaleY: 0.7 }}
                transition={isInView ? { duration: 4, repeat: Infinity, ease: "easeInOut", delay: 0.8 } : { duration: 0.2 }}
                style={{ originY: 1 }}
                className="flex-1 h-full bg-secondary/70 rounded-t-md will-change-transform"
              />
              <motion.div
                animate={isInView ? { scaleY: [0.5, 0.95, 0.65, 1, 0.5] } : { scaleY: 0.85 }}
                transition={isInView ? { duration: 4, repeat: Infinity, ease: "easeInOut", delay: 1.2 } : { duration: 0.2 }}
                style={{ originY: 1 }}
                className="flex-1 h-full bg-primary rounded-t-md shadow-[0_0_15px_rgba(0,0,0,0.3)] will-change-transform"
              />
            </div>
          </motion.div>

          {/* Card 3: Top Layer (AI & Node Floating Widget) */}
          <motion.div
            animate={
              isHovered
                ? { z: 125, x: 95, y: -75, rotateZ: 10 }
                : isInView
                  ? {
                      z: [55, 85, 55],
                      x: [35, 55, 35],
                      y: [-35, -55, -35],
                      rotateZ: [12, 17, 12],
                    }
                  : { z: 70, x: 45, y: -45, rotateZ: 14 }
            }
            transition={
              isHovered
                ? { type: "spring", stiffness: 60, damping: 15 }
                : isInView
                  ? { duration: 4.8, repeat: Infinity, ease: "easeInOut", delay: 0.4 }
                  : { duration: 0.2 }
            }
            className="absolute z-20 w-48 h-48 lg:w-56 lg:h-56 bg-white/90 rounded-2xl border border-white/80 shadow-[0_20px_50px_rgba(0,0,0,0.12)] p-5 flex flex-col items-center justify-center gap-4 will-change-transform"
            style={{ transformStyle: "preserve-3d" }}
          >
            {/* AI Node Graphic */}
            <div className="relative w-20 h-20 rounded-full border border-primary/30 flex items-center justify-center">
              <motion.div
                animate={isInView ? { rotate: 360 } : { rotate: 0 }}
                transition={isInView ? { duration: 6, repeat: Infinity, ease: "linear" } : { duration: 0.2 }}
                className="absolute inset-[-4px] rounded-full border-[3px] border-transparent border-t-primary will-change-transform"
              ></motion.div>
              <motion.div
                animate={isInView ? { rotate: -360 } : { rotate: 0 }}
                transition={isInView ? { duration: 9, repeat: Infinity, ease: "linear" } : { duration: 0.2 }}
                className="absolute inset-[-10px] rounded-full border border-dashed border-primary/20 will-change-transform"
              ></motion.div>
              <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center">
                <div className="w-4 h-4 bg-primary rounded-full animate-pulse shadow-[0_0_15px_var(--color-primary)]"></div>
              </div>
            </div>
            <div className="text-center">
              <div className="h-2.5 w-20 bg-primary/70 rounded-full mx-auto mb-2"></div>
              <div className="h-1.5 w-12 bg-secondary/40 rounded-full mx-auto"></div>
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}
