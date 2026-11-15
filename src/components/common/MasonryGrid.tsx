"use client";

import React, { useEffect, useLayoutEffect, useState, useMemo } from "react";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface MasonryGridProps {
  children: React.ReactNode;
  breakpoints: Record<number, number>;
  defaultCols?: number;
}

function getColumnCount(breakpoints: Record<number, number>, defaultCols: number): number {
  let newCols = defaultCols;
  const sortedKeys = Object.keys(breakpoints)
    .map(Number)
    .sort((a, b) => b - a);
  for (const bp of sortedKeys) {
    if (window.innerWidth >= bp) {
      newCols = breakpoints[bp];
      break;
    }
  }
  return newCols;
}

export function MasonryGrid({ children, breakpoints, defaultCols = 2 }: MasonryGridProps) {
  const [cols, setCols] = useState(defaultCols);

  useIsomorphicLayoutEffect(() => {
    const updateCols = () => {
      setCols(getColumnCount(breakpoints, defaultCols));
    };

    updateCols();
    window.addEventListener("resize", updateCols);
    return () => window.removeEventListener("resize", updateCols);
  }, [breakpoints, defaultCols]);

  const columns = useMemo(() => {
    const colsArray: React.ReactNode[][] = Array.from({ length: cols }, () => []);

    const flattenChildren = (nodes: React.ReactNode): React.ReactNode[] => {
      const flat: React.ReactNode[] = [];
      React.Children.forEach(nodes, (child) => {
        if (React.isValidElement(child) && child.type === React.Fragment) {
          flat.push(
            ...flattenChildren(
              (child as React.ReactElement<{ children?: React.ReactNode }>).props.children
            )
          );
        } else if (child) {
          flat.push(child);
        }
      });
      return flat;
    };

    const flatChildren = flattenChildren(children);
    flatChildren.forEach((child, index) => {
      colsArray[index % cols].push(child);
    });
    return colsArray;
  }, [children, cols]);

  return (
    <div className="flex w-full items-start gap-4 sm:gap-6">
      {columns.map((col, i) => (
        <div key={i} className="flex-1 flex flex-col gap-4 sm:gap-6">
          {col}
        </div>
      ))}
    </div>
  );
}
