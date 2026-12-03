/**
 * InspectorStatusBadge — the inspector response's status badge is coloured by
 * its Tone and weighted by its Emphasis through the shared Tone helper. An
 * unknown tone degrades to neutral; an unknown emphasis to subtle.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { InspectorStatusBadge } from "@/base/shell/partials/InspectorContext";
import type { InspectorResponse } from "@/base/shell/partials/InspectorContext";
import { toneBadgeClass } from "@/base/utils/tone";

afterEach(cleanup);

describe("InspectorStatusBadge", () => {
  it("renders nothing without a badge", () => {
    const { container } = render(<InspectorStatusBadge data={{ tone: "success" }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("colours a known tone as a subtle pill by default", () => {
    render(<InspectorStatusBadge data={{ badge: "Active", tone: "success" }} />);
    const badge = screen.getByTestId("inspector-status-badge");
    expect(badge).toHaveTextContent("Active");
    expect(badge).toHaveAttribute("data-tone", "success");
    expect(badge).toHaveAttribute("data-emphasis", "subtle");
    expect(badge.className).toContain(toneBadgeClass("success", "subtle"));
  });

  it("draws a strong badge as the solid fill", () => {
    render(
      <InspectorStatusBadge data={{ badge: "Failed", tone: "danger", badgeEmphasis: "strong" }} />,
    );
    const badge = screen.getByTestId("inspector-status-badge");
    expect(badge).toHaveAttribute("data-emphasis", "strong");
    expect(badge.className).toContain("bg-destructive");
    expect(badge.className).toContain("text-destructive-foreground");
  });

  it("degrades an unknown tone to neutral and an unknown emphasis to subtle", () => {
    render(
      <InspectorStatusBadge
        data={{ badge: "Queued", tone: "destructive", badgeEmphasis: "loud" }}
      />,
    );
    const badge = screen.getByTestId("inspector-status-badge");
    expect(badge).toHaveAttribute("data-tone", "neutral");
    expect(badge).toHaveAttribute("data-emphasis", "subtle");
    expect(badge.className).toContain(toneBadgeClass("neutral", "subtle"));
  });

  it("degrades a missing tone to neutral", () => {
    const data: InspectorResponse = { title: "Connector", badge: "Idle", sections: [] };
    render(<InspectorStatusBadge data={data} />);
    expect(screen.getByTestId("inspector-status-badge")).toHaveAttribute("data-tone", "neutral");
  });
});
