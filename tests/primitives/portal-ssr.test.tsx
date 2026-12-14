// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Dialog, DialogContent, DialogTitle } from "@/primitives/reui/dialog";

describe("server rendering", () => {
  it("renders a portal-bearing primitive without a document", () => {
    expect(() =>
      renderToString(
        <Dialog open>
          <DialogContent>
            <DialogTitle>x</DialogTitle>
          </DialogContent>
        </Dialog>,
      ),
    ).not.toThrow();
  });
});
