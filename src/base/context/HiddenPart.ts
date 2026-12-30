"use client";

import { createContext } from "react";

/** Whether this is in a part of the page that is hidden now, such as a tab that is not the open one. */
export const HiddenPart = createContext(false);
