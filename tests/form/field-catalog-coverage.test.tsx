/**
 * Every form component the wire contract declares has a renderer.
 *
 * The catalog is read from the mirrored `FormComponent` enum, not from a list
 * kept by hand, so a new value in the contract fails here until `FormField`
 * renders it. The AI contract manifest must list the same components.
 *
 * The `FieldType` enum (the server's input catalogue) is iterated too: every
 * input type the server declares must be a form component, so it renders.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";
import "../lazy-fields";

import { FormField, type FieldDescriptor } from "@/base/form/FormField";
import { I18nProvider } from "@/i18n/I18nProvider";

const ROOT = join(__dirname, "..", "..");

const contract = JSON.parse(
  readFileSync(join(ROOT, "packages/contracts/schema/page-contract.json"), "utf8"),
) as {
  $defs: {
    FormComponent: { enum: string[] };
    FieldType: { enum: string[] };
    FormFieldNode: {
      oneOf: { properties: { component: { const?: string; enum?: string[] } } }[];
    };
  };
};

const catalog = contract.$defs.FormComponent.enum;

const fieldTypes = contract.$defs.FieldType.enum;

const manifest = JSON.parse(
  readFileSync(join(ROOT, "docs/public/schemas/ai-contract-manifest.json"), "utf8"),
) as { fields: { component: string; unionType?: string }[] };

const UNKNOWN = /Unknown field component/;

function neutralValue(component: string): unknown {
  switch (component) {
    case "multiselect":
    case "tags":
      return [];
    case "checkbox":
    case "switch":
      return false;
    case "int":
    case "float":
    case "currency":
    case "slider":
    case "rating":
    case "duration":
    case "file":
    case "date_range":
      return null;
    default:
      return "";
  }
}

function renderComponent(component: string): void {
  const field = {
    kind: "field",
    key: `f_${component}`,
    component,
    props: {
      label: `Field ${component}`,
      options: [
        { value: "a", label: "Option A" },
        { value: "b", label: "Option B" },
      ],
    },
  } as FieldDescriptor;
  render(
    <I18nProvider>
      <FormField field={field} value={neutralValue(component)} onChange={() => {}} />
    </I18nProvider>,
  );
}

afterEach(() => cleanup());

describe("form field catalog coverage", () => {
  it("reads a non-empty catalog from the contract", () => {
    expect(catalog.length).toBeGreaterThan(30);
    expect(catalog).toEqual(expect.arrayContaining(["richtext", "time", "autocomplete"]));
  });

  it.each(catalog)("renders %s", { timeout: 15000 }, async (component) => {
    renderComponent(component);
    // Lazy fields first show a skeleton; wait for it to resolve.
    await waitFor(() => expect(document.querySelector('[data-slot="skeleton"]')).toBeNull(), {
      timeout: 10000,
    });
    expect(screen.queryByText(UNKNOWN)).toBeNull();
  });

  it("reads a non-empty input catalogue from the contract", () => {
    expect(fieldTypes.length).toBeGreaterThan(20);
  });

  it.each(fieldTypes)("maps the server input type %s to a form component", (fieldType) => {
    expect(catalog).toContain(fieldType);
  });

  it("shows the unknown-component message for a component outside the catalog", () => {
    renderComponent("not_a_component");
    expect(screen.getByText(UNKNOWN)).toBeDefined();
  });

  it("lists every catalog component, and only those, in the AI contract manifest", () => {
    const listed = manifest.fields.map((field) => field.component);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual([...catalog].sort());
  });

  it("gives every manifest field the type of its own branch of the union", () => {
    const branches = contract.$defs.FormFieldNode.oneOf.map(({ properties }) => {
      const { component } = properties;
      return component.const !== undefined ? [component.const] : component.enum!;
    });
    for (const { component, unionType } of manifest.fields) {
      if (!unionType) continue;
      const names = branches.find((branch) => branch.includes(component));
      expect(unionType, component).toBe(
        `Extract<FormFieldNode, { component: ${names!.map((n) => `"${n}"`).join(" | ")} }>`,
      );
    }
  });
});
