import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { LoadingButton } from "@/base/partials/LoadingButton";
import { Switch } from "@/primitives/reui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/primitives/reui/tooltip";

afterEach(() => cleanup());

describe("LoadingButton (middag-react#207)", () => {
  // jsdom applies no stylesheet, so both stacked layers count as text here;
  // the browser suite (tests/css/host-isolation.test.ts) checks that only the
  // active one is visible and that the width holds.
  const layers = (button: HTMLElement) => ({
    label: button.querySelector('[data-slot="loading-button-label"]'),
    progress: button.querySelector('[data-slot="loading-button-progress"]'),
  });

  it("is a plain button while idle, with the loading layer ready in place", () => {
    const onClick = vi.fn();
    render(<LoadingButton onClick={onClick}>Save</LoadingButton>);
    const button = screen.getByRole("button");
    expect(button.getAttribute("aria-busy")).toBeNull();
    expect(button.hasAttribute("data-loading")).toBe(false);
    expect(layers(button).label?.textContent).toBe("Save");
    // Rendered while idle too: the width is reserved for it.
    expect(layers(button).progress?.textContent).toBe("Save");
    expect(screen.getByRole("status").textContent).toBe("");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("marks busy, shows the spinner with the loading text and announces it", () => {
    render(
      <LoadingButton loading loadingText="Saving…">
        Save
      </LoadingButton>,
    );
    const button = screen.getByRole("button");
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.hasAttribute("data-loading")).toBe(true);
    // Not disabled: keyboard focus stays where the user put it.
    expect((button as HTMLButtonElement).disabled).toBe(false);
    const { label, progress } = layers(button);
    expect(label?.textContent).toBe("Save");
    expect(progress?.textContent).toBe("Saving…");
    expect(progress?.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("Saving…");
  });

  it("uses its own label next to the spinner when no loading text is given", () => {
    render(<LoadingButton loading>Delete</LoadingButton>);
    expect(layers(screen.getByRole("button")).progress?.textContent).toBe("Delete");
    expect(screen.getByRole("status").textContent).toBe("Delete");
  });

  it("ignores clicks while loading (Enter and Space reach it as clicks), and keeps focus", () => {
    const onClick = vi.fn();
    render(
      <LoadingButton loading onClick={onClick}>
        Save
      </LoadingButton>,
    );
    const button = screen.getByRole("button");
    button.focus();
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.doubleClick(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button);
  });

  it("does not submit its form while loading", () => {
    const onSubmit = vi.fn((event: Event) => event.preventDefault());
    const { container } = render(
      <form>
        <input name="title" />
        <LoadingButton type="submit" loading>
          Save
        </LoadingButton>
      </form>,
    );
    const form = container.querySelector("form")!;
    form.addEventListener("submit", onSubmit);
    fireEvent.click(screen.getByRole("button"));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("acts again once loading ends", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <LoadingButton loading onClick={onClick}>
        Save
      </LoadingButton>,
    );
    fireEvent.click(screen.getByRole("button"));
    rerender(<LoadingButton onClick={onClick}>Save</LoadingButton>);
    fireEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("keeps the caller's aria-disabled when idle and passes variants through", () => {
    render(
      <LoadingButton variant="destructive" size="sm" aria-disabled>
        Delete
      </LoadingButton>,
    );
    const button = screen.getByRole("button");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.getAttribute("data-variant")).toBe("destructive");
    expect(button.getAttribute("data-size")).toBe("sm");
  });

  it("renders the child element as is with asChild, without the loading state", () => {
    render(
      <LoadingButton asChild loading>
        <a href="/next">Next</a>
      </LoadingButton>,
    );
    const link = screen.getByRole("link", { name: "Next" });
    expect(link.getAttribute("aria-busy")).toBeNull();
    expect(link.querySelector('[data-slot="loading-button-progress"]')).toBeNull();
  });
});

describe("Tooltip (middag-react#207)", () => {
  it("opens on keyboard focus and passes the wide width through", async () => {
    render(
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger>Info</TooltipTrigger>
          <TooltipContent data-width="wide">A longer explanation.</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );
    act(() => screen.getByRole("button", { name: "Info" }).focus());
    const content = await screen.findByRole("tooltip");
    expect(content.textContent).toContain("A longer explanation.");
    const box = document.querySelector('[data-slot="tooltip-content"]');
    expect(box?.getAttribute("data-width")).toBe("wide");
  });
});

describe("Switch icons (middag-react#207)", () => {
  it("passes data-icons to the switch, which keeps its role and state", () => {
    render(<Switch data-icons="" aria-label="Notifications" defaultChecked />);
    const control = screen.getByRole("switch", { name: "Notifications" });
    expect(control.hasAttribute("data-icons")).toBe(true);
    expect(control.getAttribute("data-state")).toBe("checked");
    expect(control.getAttribute("aria-checked")).toBe("true");
  });
});
