"use client";

import { createContext } from "react";

import type { UnsavedHolder } from "@/lib/unsaved";

/** The unsaved forms inside a part that can be closed alone, such as a dialog. */
export const UnsavedScope = createContext<Set<UnsavedHolder> | null>(null);
