"use client";

import React, { useRef, useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";

interface BorderGlowProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  glowColor?: string;
  glowSize?: number;
  borderWidth?: number;
  borderRadius?: string;
  className?: string;
  containerClassName?: string;
  fillColor?: string;
}

export function BorderGlow({
  children,
  glowColor = "var(--t-accent)",
  glowSize = 350,
  borderWidth = 1.5,
  borderRadius = "1.75rem",
  className,
  containerClassName,
  fillColor = "var(--t-bg)",
  ...props
}: BorderGlowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: 200, y: 100 });
  const [isHovered, setIsHovered] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setPosition({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
    setHasInteracted(true);
  }, []);

  const handleMouseEnter = useCallback(() => {
    setIsHovered(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
  }, []);

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={cn("relative overflow-hidden group transition-all duration-300", containerClassName)}
      style={{
        borderRadius,
        padding: `${borderWidth}px`,
      }}
      {...props}
    >
      {/* Dynamic Cursor-following Glow Effect */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out"
        style={{
          borderRadius,
          opacity: isHovered ? 1 : 0.35,
          background: `radial-gradient(${glowSize}px circle at ${position.x}px ${position.y}px, ${glowColor} 0%, color-mix(in srgb, var(--t-accent) 40%, transparent) 40%, transparent 80%)`,
        }}
      />

      {/* Subtle Static Ambient Border */}
      <div
        className="pointer-events-none absolute inset-0 border border-white/10"
        style={{ borderRadius }}
      />

      {/* Solid Inner Card Content (No blur, crisp solid dark surface) */}
      <div
        className={cn("relative h-full w-full", className)}
        style={{
          borderRadius: `calc(${borderRadius} - ${borderWidth}px)`,
          backgroundColor: fillColor,
        }}
      >
        {children}
      </div>
    </div>
  );
}
