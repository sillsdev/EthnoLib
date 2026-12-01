/**
 * Which words the sample paragraph shows, and where they came from.
 *
 * Two sources: what the user typed themselves, and real writing in their language
 * fetched from a language data set. The pane names the data set for the second,
 * because a passage whose origin is unstated cannot be checked.
 *
 * There used to be a third, nonsense built out of the alphabet and labelled
 * "(Lorem Ipsum style)". It is gone. To anyone who cannot read the language — and
 * to plenty who can — invented words are indistinguishable from a real passage,
 * so the box quietly asserted we had found writing in their language when we had
 * not. Showing nothing and saying so is the honest answer, and it turns the box
 * into the invitation it should always have been: type a sentence of your own.
 *
 * Kept free of React so the precedence and the emptied-box rule can be tested on
 * their own.
 */

export type SampleTextSource = "custom" | "language";

export interface SampleTextChoice {
  text: string;
  source: SampleTextSource;
  /**
   * Who supplied the words, for the "language" case only — the name the heading
   * shows, e.g. "Google Fonts language data".
   */
  sourceName?: string;
  /** A page a person could visit to see that source, where there is one. */
  sourceUrl?: string;
}

export interface SampleTextInput {
  /** What the user has typed over the sample, if they have typed anything. */
  custom?: string;
  /**
   * Real writing in the language and the name of whoever supplied it. May be
   * several lines.
   */
  languageSample?: { text: string; source: string; sourceUrl?: string };
}

/**
 * What to show, and what to call it. Undefined when we have no words for this
 * language — the pane then shows an empty box saying so, rather than filling it
 * with something we made up.
 */
export function chooseSampleText({
  custom,
  languageSample,
}: SampleTextInput): SampleTextChoice | undefined {
  // The user's own text goes through as they typed it, whitespace and all; only
  // whether it is empty is decided for them.
  if (custom && custom.trim().length > 0) {
    return { text: custom, source: "custom" };
  }
  // One paragraph. The passages these come from run to several, and the pane has
  // room for a taste rather than a page.
  const paragraph = languageSample?.text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (paragraph && languageSample) {
    return {
      text: paragraph,
      source: "language",
      sourceName: languageSample.source,
      sourceUrl: languageSample.sourceUrl,
    };
  }
  return undefined;
}

/**
 * What the host should remember after an edit.
 *
 * A box the user has emptied is not an empty sample — it is the user taking their
 * own version back, so the answer is nothing, and the next time the sample is
 * built it comes from the language again.
 */
export function editedSampleText(typed: string): string | undefined {
  return typed.trim().length > 0 ? typed : undefined;
}

/**
 * Whether a sample the user rewrote should still be shown now that the language
 * has changed from `before` to `after`.
 *
 * It should not. Their text takes precedence over everything, so left in place it
 * becomes the only sample they can ever see again: words in the old language's
 * letters, sitting under the new language's name, with the passage fetched for
 * the new one hidden behind them. A rewritten sample belongs to the language it
 * was typed for.
 *
 * Two changes that look like a switch and are not:
 *  - the same tag written differently, or with space around it, is one language;
 *  - a host that works its language out asynchronously goes from nothing to a
 *    tag on a later render, and does that while restoring the text the user typed
 *    for that very language. Nothing-to-a-tag is the language arriving, so only a
 *    move between two named languages counts.
 */
export function customSampleSurvivesLanguageChange(
  before: string | undefined,
  after: string | undefined
): boolean {
  const was = before?.trim().toLowerCase();
  const now = after?.trim().toLowerCase();
  if (!was || !now) return true;
  return was === now;
}

/**
 * What the heading says after "Sample Text".
 *
 * Real writing is named by its data set rather than described as "in your
 * language": somebody looking at an unfamiliar paragraph needs to know where it
 * came from before they can say whether it is right.
 */
export function sampleTextSourceLabel(choice: SampleTextChoice): string {
  switch (choice.source) {
    case "custom":
      return "(Custom)";
    case "language":
      return `(${choice.sourceName})`;
  }
}

/**
 * What the empty box says when we found nothing in this language.
 *
 * An apology and an invitation, in that order, because the honest reading of an
 * empty sample box is that we let them down: judging a font without seeing your
 * own words in it is close to impossible, and we couldn't supply them.
 */
export function missingSampleTextPrompt(languageName?: string): string {
  const language = languageName?.trim() || "this language";
  return `No sample text for ${language}, sorry. Type a sentence here.`;
}
