/**
 * FormPanelBlock.lazy — Suspense wrapper that code-splits the heavy form_panel block.
 *
 * react-hook-form + zod (+ @hookform/resolvers) load only when a page actually
 * renders a form_panel. register-defaults registers THIS wrapper, not the heavy
 * module, keeping the engine's base bundle lean (mirrors the field lazies in
 * FormField.tsx).
 */

import { lazy, Suspense, type ReactElement } from "react";

import type { FormPanelBlockProps } from "@/base/blocks/FormPanelBlock";
import { Skeleton } from "@/primitives/reui/skeleton";

const LazyFormPanelBlock = lazy(() =>
  import("@/base/blocks/FormPanelBlock").then((m) => ({ default: m.FormPanelBlock })),
);

/** Form-shaped placeholder shown while the heavy form_panel chunk loads. */
function FormSkeleton(): ReactElement {
  return (
    <div className="mx-auto max-w-[720px] space-y-6">
      <Skeleton className="rounded-small h-9 w-full" />
      <Skeleton className="rounded-small h-9 w-full" />
      <Skeleton className="rounded-small h-24 w-full" />
      <Skeleton className="rounded-small h-9 w-40" />
    </div>
  );
}

/** Same props as FormPanelBlock, `headingLevel` included; forwarded as is. */
export function FormPanelBlockLazy(props: FormPanelBlockProps): ReactElement {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <LazyFormPanelBlock {...props} />
    </Suspense>
  );
}
