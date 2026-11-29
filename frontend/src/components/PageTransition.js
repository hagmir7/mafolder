"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export default function PageTransition({ children }) {
  const path = usePathname();
  const area = useRef(null);
  useEffect(() => {
    if (!area.current?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = area.current.animate([
      { opacity: 0, transform: "translateY(6px)" },
      { opacity: 1, transform: "translateY(0)" },
    ], { duration: 180, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    return () => animation.cancel();
  }, [path]);
  return <div ref={area} className="min-w-0" data-page-transition>{children}</div>;
}
