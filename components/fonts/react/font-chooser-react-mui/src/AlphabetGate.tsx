/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import { Button, TextField, Typography, useTheme } from "@mui/material";
import React, { useRef, useState } from "react";
import { parseAlphabet } from "@ethnolib/font-core";

/**
 * Whether the alphabet has to be asked for before anything else is shown.
 *
 * Exported because a host draws chrome around the chooser — a dialog title bar,
 * usually — and that chrome belongs to choosing a font, which is not what is
 * happening yet. The question stands on its own.
 *
 * `pending` is the case this must stay false for: a lookup still in flight looks
 * exactly like "there is no alphabet" from out here, and asking a question we
 * are a second from answering ourselves is its own insult.
 */
export function needsAlphabetFirst(
  alphabet: string | undefined,
  pending?: boolean
): boolean {
  return !pending && parseAlphabet(alphabet ?? "").size === 0;
}

export interface AlphabetGateProps {
  /** Named, so the question is about their language and not "a language". */
  languageName?: string;
  /** What they typed, once they say they are done. */
  onAlphabetChange: (alphabet: string) => void;
  className?: string;
}

/**
 * The one question the whole screen rests on, asked before the screen is shown.
 *
 * Almost everything the chooser says is an answer about the user's own letters:
 * which fonts can write them, which are missing a few, which letter shapes are
 * worth choosing between. Without an alphabet none of that is true — the list is
 * simply every font we have, the coverage marks are vacuous, and the shape rows
 * belong to whatever language the font's designer had in mind. People do not read
 * a screen that confident as "this is generic"; they read it as an answer, and
 * pick from it. So when we don't have their alphabet we say so and ask, rather
 * than showing a screen whose every claim is about somebody else.
 *
 * Deliberately not a dismissible banner over the fonts. A banner is furniture to
 * read past, and the thing behind it would still be wrong.
 */
export const AlphabetGate: React.FunctionComponent<AlphabetGateProps> = ({
  languageName,
  onAlphabetChange,
  className,
}) => {
  const theme = useTheme();
  const [typed, setTyped] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const language = languageName?.trim() || "your language";
  const ready = typed.trim().length > 0;

  /**
   * Most people arrive with the alphabet already copied from wherever they keep
   * it, and typing ɛ ŋ ʉ by hand is exactly the part they cannot do — the
   * keyboard that produces those letters is often the thing they are here to set
   * up. Reading the clipboard needs permission, and a browser that refuses (or
   * doesn't have the API at all) leaves them in the field with the cursor
   * blinking, where Ctrl+V still works.
   */
  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) setTyped(text.trim());
    } catch {
      // Nothing to say: the fallback is the thing they were going to do anyway.
    }
    field.current?.focus();
  }

  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onAlphabetChange(typed.trim());
      }}
      css={css`
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 28px 32px;
      `}
    >
      <Typography
        variant="h3"
        css={css`
          font-size: 22px;
          font-weight: 400;
        `}
      >
        {`What letters does ${language} use?`}
      </Typography>

      <Typography
        variant="body1"
        css={css`
          color: ${theme.palette.text.secondary};
          line-height: 1.6;
        `}
      >
        {`Our database doesn't have the ${language} alphabet yet. So before we get started, please enter it below.`}
      </Typography>

      <TextField
        autoFocus
        multiline
        minRows={2}
        placeholder="a b c ..."
        inputRef={field}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        css={css`
          /* An alphabet is not a sentence: it should be as easy to check by eye
             as it is to type, so it is set larger than the field's body size. */
          .MuiInputBase-input {
            font-size: 19px;
            line-height: 1.7;
          }
        `}
      />

      <div
        css={css`
          display: flex;
          justify-content: space-between;
          align-items: center;
        `}
      >
        <Button type="button" onClick={() => void pasteFromClipboard()}>
          Paste
        </Button>
        <Button type="submit" variant="contained" disabled={!ready}>
          Proceed
        </Button>
      </div>
    </form>
  );
};
