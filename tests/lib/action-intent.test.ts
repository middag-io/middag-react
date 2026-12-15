import { describe, expect, it } from "vitest";

import {
  buttonPropsForIntent,
  buttonVariantForIntent,
  isDangerIntent,
} from "@/base/utils/action-intent";

describe("isDangerIntent", () => {
  it("is true for danger", () => {
    expect(isDangerIntent("danger")).toBe(true);
  });

  it("treats an unknown intent as destructive", () => {
    expect(isDangerIntent("nuke")).toBe(true);
  });

  it.each(["primary", "secondary", "success", "warning", "info", "link", "ghost"])(
    "is false for the known intent %s",
    (intent) => {
      expect(isDangerIntent(intent)).toBe(false);
    },
  );

  it("is false when no intent is given", () => {
    expect(isDangerIntent(undefined)).toBe(false);
    expect(isDangerIntent("")).toBe(false);
  });
});

describe("buttonVariantForIntent", () => {
  it.each([
    ["primary", "default"],
    ["secondary", "secondary"],
    ["danger", "destructive"],
    ["ghost", "ghost"],
    ["link", "link"],
    ["success", "default"],
    ["warning", "default"],
    ["info", "default"],
  ])("maps %s to %s", (intent, variant) => {
    expect(buttonVariantForIntent(intent, "outline")).toBe(variant);
  });

  it("styles an unknown intent as destructive and a missing one with the fallback", () => {
    expect(buttonVariantForIntent("nuke", "outline")).toBe("destructive");
    expect(buttonVariantForIntent(undefined, "outline")).toBe("outline");
  });
});

describe("buttonPropsForIntent", () => {
  it.each(["success", "warning", "info"])("paints %s with its role color", (intent) => {
    expect(buttonPropsForIntent(intent, "outline")).toEqual({
      variant: "default",
      "data-intent": intent,
    });
  });

  it.each(["primary", "danger", "link", "nuke"])("adds no role color to %s", (intent) => {
    expect(buttonPropsForIntent(intent, "outline")).not.toHaveProperty("data-intent");
  });
});
