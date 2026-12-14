/**
 * Every portal mounts inside #middag-portals.
 *
 * The five shapes below are not a sample: they are the four portal vendors
 * and the one unmarked shape the consuming plugin catalogued, each after a
 * production failure — the 71px action menu, the invisible confirm dialog
 * that swallowed the click, the transparent select, the Base UI combobox.
 * A portal that reaches document.body gets none of the scoped utilities.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import "../setup";

import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/primitives/reui/combobox";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/primitives/reui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/primitives/reui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/primitives/reui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/primitives/reui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/primitives/reui/tooltip";

/** jsdom implements neither, and Radix calls both while opening. */
function shimPointerApis(): void {
  const proto = window.HTMLElement.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.setPointerCapture ??= () => undefined;
  proto.releasePointerCapture ??= () => undefined;
  proto.scrollIntoView ??= () => undefined;
}

/** Radix triggers open on pointerdown, not on click alone. */
function openTrigger(el: HTMLElement): void {
  fireEvent.pointerDown(el, { button: 0, ctrlKey: false, pointerType: "mouse" });
  fireEvent.click(el);
}

function portalContainer(): HTMLElement | null {
  return document.getElementById("middag-portals");
}

/** Anything the library portalled straight onto <body> is a leak. */
function leakedToBody(): Element[] {
  return Array.from(
    document.body.querySelectorAll(
      ":scope > [data-radix-popper-content-wrapper], :scope > [data-base-ui-portal], :scope > [data-slot]",
    ),
  );
}

afterEach(cleanup);

describe("portal container", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    shimPointerApis();
  });

  it("dropdown-menu renders inside the portal container", async () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>row action</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    openTrigger(screen.getByText("open"));
    expect(portalContainer()?.textContent).toContain("row action");
    expect(leakedToBody()).toEqual([]);
  });

  it("dialog renders inside the portal container", async () => {
    render(
      <Dialog>
        <DialogTrigger>open</DialogTrigger>
        <DialogContent>
          <DialogTitle>delete automation</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    openTrigger(screen.getByText("open"));
    expect(portalContainer()?.textContent).toContain("delete automation");
    expect(leakedToBody()).toEqual([]);
  });

  it("popover renders inside the portal container", async () => {
    render(
      <Popover>
        <PopoverTrigger>open</PopoverTrigger>
        <PopoverContent>popover body</PopoverContent>
      </Popover>,
    );
    openTrigger(screen.getByText("open"));
    expect(portalContainer()?.textContent).toContain("popover body");
    expect(leakedToBody()).toEqual([]);
  });

  it("select renders inside the portal container", async () => {
    render(
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="pick" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">if the user already exists</SelectItem>
        </SelectContent>
      </Select>,
    );
    openTrigger(screen.getByText("pick"));
    expect(portalContainer()?.textContent).toContain("if the user already exists");
    expect(leakedToBody()).toEqual([]);
  });

  it("combobox renders inside the portal container", async () => {
    // Base UI is the second portal vendor and the only one whose container
    // prop could mean something different from Radix's. Everything else here
    // is Radix; without this case that vendor is covered by typecheck alone.
    render(
      <Combobox open>
        <ComboboxInput placeholder="pick" />
        <ComboboxContent>
          <ComboboxList>
            <ComboboxItem value="a">entity picker option</ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );
    expect(portalContainer()?.textContent).toContain("entity picker option");
    expect(leakedToBody()).toEqual([]);
  });

  it("tooltip renders inside the portal container", async () => {
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger>hover me</TooltipTrigger>
          <TooltipContent>tooltip body</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );
    await act(async () => {
      fireEvent.focus(screen.getByText("hover me"));
      fireEvent.pointerEnter(screen.getByText("hover me"), { pointerType: "mouse" });
    });
    expect(portalContainer()?.textContent).toContain("tooltip body");
    expect(leakedToBody()).toEqual([]);
  });
});

/**
 * dnd-kit's DragOverlay is not a Radix portal and does not appear in the
 * issue's scope, but it reaches document.body the same way and loses the same
 * styles: a dragged card with no background over the board.
 */
describe("drag overlay", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    shimPointerApis();
  });

  it("sortable mounts its drag overlay inside the portal container", async () => {
    const { Sortable, SortableOverlay } = await import("@/primitives/reui/sortable");
    render(
      <Sortable value={[{ id: "1" }]} onValueChange={() => {}} getItemValue={(i) => i.id}>
        <SortableOverlay />
      </Sortable>,
    );
    // dnd-kit renders nothing until a drag is active, so the proof is where the
    // overlay ASKED to mount: the container exists only because the overlay
    // called getPortalContainer(). With document.body hardcoded it stayed null.
    expect(portalContainer()).not.toBeNull();
    expect(leakedToBody()).toEqual([]);
  });
});
