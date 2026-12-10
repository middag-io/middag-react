/**
 * EmptyPlaceholder illustration.
 *
 * Without a producer-given `icon`, each variant draws its Spot illustration;
 * a given `icon` (the wire contract's `icon`) is still honored, and an
 * unknown variant gets the default look.
 */

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { EmptyPlaceholder, type EmptyPlaceholderVariant } from "@/base/partials/EmptyPlaceholder";

describe("EmptyPlaceholder illustration", () => {
  afterEach(() => cleanup());

  it.each([
    ["first_use", "empty"],
    ["no_results", "no-results"],
    ["error", "error"],
    ["permission", "no-access"],
    ["compact", "empty"],
    ["inline", "empty"],
  ] as [EmptyPlaceholderVariant, string][])(
    "draws the %s variant with the %s spot",
    (variant, spot) => {
      const { container } = render(<EmptyPlaceholder variant={variant} title="Nothing here" />);
      const svg = container.querySelector('[data-slot="spot"]');
      expect(svg?.getAttribute("data-spot")).toBe(spot);
      expect(svg?.getAttribute("aria-hidden")).toBe("true");
    },
  );

  it("keeps a producer-given icon instead of the spot", () => {
    const { container } = render(
      <EmptyPlaceholder variant="first_use" icon="book" title="No courses" />,
    );
    expect(container.querySelector('[data-slot="spot"]')).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("uses the type scale for the title and description", () => {
    const { getByRole, getByText } = render(
      <EmptyPlaceholder title="No courses" description="Create the first one." />,
    );
    expect(getByRole("heading", { name: "No courses" }).className).toContain("type-heading-sm");
    expect(getByText("Create the first one.").className).toContain("type-body");
  });
});
