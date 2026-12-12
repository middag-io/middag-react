/**
 * Server-mode dense_table keys (ui v2.0.0-rc.9): the generated BlockDescriptor
 * schema stays strict like the producer, so a server-mode table (meta.clientSide
 * not exactly true) needs a snake_case key that is not a reserved query parameter.
 */
import { describe, expect, it } from "vitest";

import { BlockDescriptorSchema } from "@/contracts/generated/schemas";

const table = (key: string, meta?: Record<string, unknown>) => ({
  type: "dense_table",
  key,
  data: { columns: [], rows: [] },
  ...(meta ? { meta } : {}),
});

describe("BlockDescriptorSchema server-mode dense_table key", () => {
  it("accepts a minimal snake_case table", () => {
    expect(BlockDescriptorSchema.safeParse(table("users_list")).success).toBe(true);
  });

  it("rejects a hyphenated key without meta", () => {
    expect(BlockDescriptorSchema.safeParse(table("users-list")).success).toBe(false);
  });

  it("accepts a hyphenated key when meta.clientSide is true", () => {
    expect(BlockDescriptorSchema.safeParse(table("users-list", { clientSide: true })).success).toBe(
      true,
    );
  });

  it('rejects a hyphenated key when meta.clientSide is the string "true"', () => {
    expect(
      BlockDescriptorSchema.safeParse(table("users-list", { clientSide: "true" })).success,
    ).toBe(false);
  });

  it('rejects the reserved key "page" without meta', () => {
    expect(BlockDescriptorSchema.safeParse(table("page")).success).toBe(false);
  });
});
