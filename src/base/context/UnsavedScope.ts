"use client";

import { createContext } from "react";

import type { UnsavedHolder } from "@/lib/unsaved";

/**
 * The unsaved forms inside each part around that can be closed or hidden alone,
 * such as a dialog or a tab.
 */
export const UnsavedScope = createContext<readonly Set<UnsavedHolder>[]>([]);
