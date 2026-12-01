import { describe, expect, it } from "vitest";
import { alphabetKey, textKey, tagHasScript } from "./langdata";

/**
 * These keys are the identity of a claim: two submissions with the same key
 * land on one database row (see supporting-data/sql/create-tables.sql). So
 * what they must guarantee is that harmless variation — order, spacing,
 * Unicode encoding — converges, while real differences don't.
 */
describe("alphabetKey", () => {
  it("treats the same inventory in a different order as the same claim", () => {
    expect(alphabetKey("b a ch")).toBe(alphabetKey("ch b a"));
  });

  it("collapses spacing and stray whitespace", () => {
    expect(alphabetKey("  a   b\n c ")).toBe(alphabetKey("a b c"));
  });

  it("converges NFC and NFD spellings of the same letter", () => {
    expect(alphabetKey("é")).toBe(alphabetKey("é"));
  });

  it("does not case-fold: listing uppercase forms is information", () => {
    expect(alphabetKey("A a")).not.toBe(alphabetKey("a"));
  });

  it("keeps multigraphs as single entries", () => {
    expect(alphabetKey("ch a")).toBe("a ch");
  });
});

describe("textKey", () => {
  it("collapses whitespace and trims, but keeps wording and case", () => {
    expect(textKey("  Two words.\n\nMore.  ")).toBe("Two words. More.");
    expect(textKey("Two words")).not.toBe(textKey("two words"));
  });

  it("converges NFC and NFD", () => {
    expect(textKey("café")).toBe(textKey("café"));
  });
});

describe("tagHasScript", () => {
  it("accepts tags that name a writing system", () => {
    expect(tagHasScript("sr-Cyrl")).toBe(true);
    expect(tagHasScript("ff-Adlm-GN")).toBe(true);
  });

  it("rejects tags that name only a language", () => {
    expect(tagHasScript("sr")).toBe(false);
    // A region is not a script, and neither is a longer variant subtag.
    expect(tagHasScript("pt-BR")).toBe(false);
    expect(tagHasScript("de-1901")).toBe(false);
  });
});
