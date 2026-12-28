/**
 * Follow-ups of #266: the author link of an activity timeline is always
 * underlined (its colour is close to the text around it), and the BasicShell
 * content column shrinks with the viewport instead of growing to the width of a
 * wide table.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { ActivityTimelineBlock } from "@/base/blocks/ActivityTimelineBlock";
import { TimelineList } from "@/base/partials/TimelineList";
import { BasicShell } from "@/base/shell/BasicShell";
import { I18nProvider } from "@/i18n/I18nProvider";

import { block } from "../helpers";
import { mockUsePage } from "../setup";

afterEach(() => cleanup());

const page = {
  props: {
    theme: { appearance: "light", strings: {} },
    flash: {},
    locale: "en",
    scope: {},
    navigation: { tree: [], activeKey: "", footer: [] },
  },
  url: "/",
};

describe("author link of an activity timeline", () => {
  it("is underlined in the activity timeline block, without waiting for the mouse", () => {
    mockUsePage.mockReturnValue(page);
    render(
      <I18nProvider>
        <ActivityTimelineBlock
          block={block("activity_timeline", "t", {
            groups: [
              {
                label: "Today",
                entries: [
                  {
                    id: "1",
                    actor: "Alice",
                    actorHref: "/u/1",
                    action: "did it",
                    icon: "check",
                    tone: "success",
                    timestamp: 0,
                  },
                ],
              },
            ],
          })}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole("link", { name: "Alice" })).toHaveClass("underline");
  });

  it("is underlined in the timeline list, without waiting for the mouse", () => {
    mockUsePage.mockReturnValue(page);
    render(
      <I18nProvider>
        <TimelineList
          groups={[
            {
              label: "Today",
              entries: [
                { id: "1", actor: "Bob", actorHref: "/u/2", action: "did it", timestamp: 0 },
              ],
            },
          ]}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole("link", { name: "Bob" })).toHaveClass("underline");
  });
});

describe("BasicShell content column", () => {
  it("can shrink below the width of its content (min-w-0), so a wide table scrolls inside", () => {
    mockUsePage.mockReturnValue(page);
    const { container } = render(
      <I18nProvider>
        <BasicShell>
          <div>content</div>
        </BasicShell>
      </I18nProvider>,
    );

    expect(container.querySelector('[data-slot="sidebar-inset"]')).toHaveClass("min-w-0");
  });
});
