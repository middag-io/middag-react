/**
 * Every language has the texts of the reference one, `en`: none missing, none
 * left over, and the same values inside each. It is part of `npm test`, so a
 * pull request with a text that has no translation does not pass, and nothing
 * is published from it.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const FOLDER = join(__dirname, "../../src/i18n/locales");
const REFERENCE = "en";

type Texts = Record<string, string>;

const read = (language: string): Texts =>
  Object.assign(
    {},
    ...readdirSync(join(FOLDER, language)).map((file) => {
      const texts = JSON.parse(readFileSync(join(FOLDER, language, file), "utf8")) as Texts;
      return Object.fromEntries(
        Object.entries(texts).map(([key, text]) => [`${file}: ${key}`, text]),
      );
    }),
  ) as Texts;

/** `{{name}}` is filled by the library of texts, and `{name}` by ours. */
const valuesOf = (text: string) => [...new Set(text.match(/\{\{?[^{}]+\}?\}/g))].sort().join(" ");

function differences(reference: Texts, other: Texts): string[] {
  return [...new Set([...Object.keys(reference), ...Object.keys(other)])].flatMap((key) => {
    const [ours, theirs] = [reference[key], other[key]];
    if (!theirs?.trim()) return [`${key} is missing`];
    if (ours === undefined) return [`${key} is left over`];
    if (valuesOf(ours) !== valuesOf(theirs)) {
      return [`${key} has other values: "${valuesOf(ours)}" and "${valuesOf(theirs)}"`];
    }
    return [];
  });
}

const languages = readdirSync(FOLDER).filter((language) => language !== REFERENCE);

it("has a language to compare", () => {
  expect(languages).toContain("pt-BR");
  expect(Object.keys(read(REFERENCE)).length).toBeGreaterThan(300);
});

it.each([REFERENCE, ...languages])("%s has every text, with the same values", (language) => {
  expect(differences(read(REFERENCE), read(language))).toEqual([]);
});

describe("what it refuses", () => {
  const texts = { "a: one": "Delete {{name}}?", "a: two": "At least {min}" };
  it.each([
    ["a text that is missing", { "a: one": "Apagar {{name}}?" }, "a: two is missing"],
    ["an empty one", { ...texts, "a: two": " " }, "a: two is missing"],
    ["one that is left over", { ...texts, "a: three": "x" }, "a: three is left over"],
    ["another value", { ...texts, "a: one": "Apagar {{nome}}?" }, "a: one has other values"],
    ["a value that is not there", { ...texts, "a: two": "No mínimo" }, "a: two has other values"],
  ])("%s", (_name, other, said) => {
    const found = differences(texts, other);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(said);
  });
});
