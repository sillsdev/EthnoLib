import { describe, expect, it } from "vitest";
import {
  chooseSampleText,
  customSampleSurvivesLanguageChange,
  editedSampleText,
  missingSampleTextPrompt,
  sampleTextSourceLabel,
} from "./sampleText";

const GFLANGUAGES = {
  text: "real writing",
  source: "Google Fonts language data",
  sourceUrl: "https://github.com/googlefonts/lang",
};

describe("chooseSampleText", () => {
  it("prefers what the user typed over everything else", () => {
    expect(
      chooseSampleText({
        custom: "my own words",
        languageSample: GFLANGUAGES,
      })
    ).toEqual({ text: "my own words", source: "custom" });
  });

  it("keeps the user's text exactly as typed", () => {
    expect(chooseSampleText({ custom: "  spaced  out  " })?.text).toBe(
      "  spaced  out  "
    );
  });

  it("treats a whitespace-only custom text as no custom text", () => {
    expect(
      chooseSampleText({ custom: "   \n  ", languageSample: GFLANGUAGES })
    ).toEqual({
      text: "real writing",
      source: "language",
      sourceName: "Google Fonts language data",
      sourceUrl: "https://github.com/googlefonts/lang",
    });
  });

  it("takes the first non-empty line of the language's writing", () => {
    expect(
      chooseSampleText({
        languageSample: {
          ...GFLANGUAGES,
          text: "\n   \n  first line  \nsecond line",
        },
      })?.text
    ).toBe("first line");
  });

  it("carries the data set's name through to the choice", () => {
    expect(chooseSampleText({ languageSample: GFLANGUAGES })?.sourceName).toBe(
      "Google Fonts language data"
    );
  });

  it("invents nothing when there is no writing in the language", () => {
    // Deliberately not "falls back to text made from the alphabet", which is
    // what this used to do. Nonsense words read as a real passage to anyone who
    // cannot read the language, so an empty box that says so is the honest
    // answer and the pane draws the apology instead.
    expect(chooseSampleText({})).toBeUndefined();
    expect(
      chooseSampleText({
        custom: "",
        languageSample: { ...GFLANGUAGES, text: "\n \n" },
      })
    ).toBeUndefined();
  });
});

describe("editedSampleText", () => {
  it("keeps what the user typed", () => {
    expect(editedSampleText("something")).toBe("something");
  });

  it("gives back nothing once the user has cleared the box", () => {
    // The point of the rule: with nothing remembered, the next sample comes from
    // the language or the alphabet again rather than staying blank.
    expect(editedSampleText("")).toBeUndefined();
    expect(editedSampleText("   \n\t ")).toBeUndefined();
  });

  it("round-trips a cleared box back to the default", () => {
    const custom = editedSampleText("");
    const chosen = chooseSampleText({ custom, languageSample: GFLANGUAGES });
    expect(chosen?.text).toBe("real writing");
    expect(chosen?.source).toBe("language");
  });
});

describe("sampleTextSourceLabel", () => {
  it("names each source", () => {
    expect(sampleTextSourceLabel({ text: "x", source: "custom" })).toBe(
      "(Custom)"
    );
  });

  it("names the data set real writing came from", () => {
    // The whole point of the stage: the heading tells the user where the words
    // they are looking at came from, not merely that they are "in your language".
    expect(
      sampleTextSourceLabel(chooseSampleText({ languageSample: GFLANGUAGES })!)
    ).toBe("(Google Fonts language data)");
  });
});

describe("missingSampleTextPrompt", () => {
  it("apologises and asks, naming the language", () => {
    const prompt = missingSampleTextPrompt("Iceve");
    expect(prompt).toContain("sorry");
    expect(prompt).toContain("Iceve");
    expect(prompt).toContain("Type");
  });

  it("still apologises when the language has no name to give", () => {
    expect(missingSampleTextPrompt()).toContain("this language");
    expect(missingSampleTextPrompt("  ")).toContain("this language");
  });
});

describe("customSampleSurvivesLanguageChange", () => {
  it("drops text typed for another language", () => {
    // The bug this exists for: text rewritten for one language wins over every
    // other source, so left alone it is the only sample the user ever sees again.
    expect(customSampleSurvivesLanguageChange("fuv", "th")).toBe(false);
  });

  it("keeps text typed for the language still being set", () => {
    expect(customSampleSurvivesLanguageChange("fuv", "fuv")).toBe(true);
  });

  it("reads the same tag written differently as the same language", () => {
    expect(customSampleSurvivesLanguageChange("fuv", " fuv ")).toBe(true);
    expect(customSampleSurvivesLanguageChange("th-Thai", "th-thai")).toBe(true);
  });

  it("treats a language arriving as no change at all", () => {
    // A host that works the tag out asynchronously restores the user's text
    // alongside it; wiping it here would throw away the very thing the prop is
    // for.
    expect(customSampleSurvivesLanguageChange(undefined, "fuv")).toBe(true);
    expect(customSampleSurvivesLanguageChange("", "fuv")).toBe(true);
  });

  it("keeps their text when the language goes away", () => {
    expect(customSampleSurvivesLanguageChange("fuv", undefined)).toBe(true);
  });
});
