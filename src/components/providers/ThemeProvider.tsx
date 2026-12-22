"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import { useAppStore } from "@/lib/store/useAppStore";

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  const { activePalette } = useAppStore();

  React.useEffect(() => {
    document.documentElement.setAttribute("data-palette", activePalette);
  }, [activePalette]);

  return (
    <NextThemesProvider {...props}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </NextThemesProvider>
  );
}
