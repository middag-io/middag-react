/** The example in an empty document field: of the field, or of the mask that is in use. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import "../setup";

import { DocumentField } from "@/base/form/fields/DocumentField";
import { I18nProvider } from "@/i18n/I18nProvider";

afterEach(cleanup);

it.each([
  [undefined, "AB-0000"],
  ["Your number", "Your number"],
])("with %j in the field, shows %j", (placeholder, shown) => {
  render(
    <I18nProvider>
      <DocumentField
        id="d"
        value=""
        onChange={() => {}}
        documentType="badge"
        documentMasks={{ badge: { pattern: "##-####", maxLength: 7, placeholder: "AB-0000" } }}
        placeholder={placeholder}
      />
    </I18nProvider>,
  );
  expect(screen.getByRole("textbox")).toHaveAttribute("placeholder", shown);
});
