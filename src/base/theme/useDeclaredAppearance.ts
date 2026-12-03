/**
 * useDeclaredAppearance — applies the server-declared initial appearance
 * (SharedProps.theme.appearance) once per declared value.
 *
 * Shells call it so the page opens in the appearance the server declared,
 * ahead of host detection and an older stored choice. A later user toggle
 * (setAppearance) still wins and is stored; see resolveInitialAppearance.
 */

import { useLayoutEffect } from "react";

import { initDeclaredAppearance } from "@/base/theme/appearance";

export function useDeclaredAppearance(declared: unknown): void {
  useLayoutEffect(() => {
    initDeclaredAppearance(declared);
  }, [declared]);
}
