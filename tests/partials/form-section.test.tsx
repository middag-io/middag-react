/**
 * FormSection titles use the heading scale (type-heading-md, 20/24 bold) in
 * both the static and the collapsible header.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { FormSection } from "@/base/partials/FormSection";
import { I18nProvider } from "@/i18n/I18nProvider";

describe("FormSection type scale", () => {
  afterEach(() => cleanup());

  it("draws the section title with the heading style", () => {
    render(
      <I18nProvider>
        <FormSection id="course" title="Course data" description="Name and workload.">
          <div>fields</div>
        </FormSection>
      </I18nProvider>,
    );
    for (const title of screen
      .getAllByText("Course data")
      .filter((e) => e.className !== "sr-only")) {
      expect(title.className).toContain("type-heading-md");
    }
    for (const text of screen.getAllByText("Name and workload.")) {
      expect(text.className).toContain("type-body");
    }
  });
});
