"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { BRAND } from "@/lib/brand";

export function BrandLogo({
  className = "",
  source = BRAND.logo,
  priority = false,
}: {
  className?: string;
  source?: string;
  priority?: boolean;
}) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision((previous) => previous + 1);
    window.addEventListener("aulacerta:brand", refresh);
    return () => window.removeEventListener("aulacerta:brand", refresh);
  }, []);

  return (
    <Image
      src={revision ? `${source}?v=${revision}` : source}
      alt={`${BRAND.name} — ${BRAND.slogan}`}
      width={1200}
      height={650}
      unoptimized
      priority={priority}
      className={`h-auto object-contain ${className}`}
    />
  );
}

export function BrandWordmark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Image src={BRAND.icon} alt="" width={36} height={36} className="shrink-0 rounded-xl" />
      <span className={`text-xl font-bold tracking-tight ${light ? "text-white" : "text-[#082a59]"}`}>
        Aula<span className={light ? "text-[#7ed447]" : "text-[#229d23]"}>Certa</span>
      </span>
    </span>
  );
}

export function BrandCredits({ className = "" }: { className?: string }) {
  return <p className={`text-xs ${className}`}>{BRAND.credits}</p>;
}
