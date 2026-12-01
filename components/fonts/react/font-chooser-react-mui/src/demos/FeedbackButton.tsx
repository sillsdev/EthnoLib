/** @jsxImportSource @emotion/react */
import { css } from "@emotion/react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import React, { useState } from "react";
import {
  collectionConfigured,
  sendFeedback,
  type FoundFont,
} from "./collection";

/**
 * The demo's way of hearing back from the people we send it to.
 *
 * It sits in the top-right of the harness box, opposite the demo's title: the
 * one corner of the page with nothing in it, and inside the drawn box that
 * marks what belongs to the harness rather than to the component under test.
 * Earlier tries floated it bottom-right of the window and then centred it under
 * the card; both read as page furniture unrelated to the demo.
 *
 * This is demo harness, not part of the published component. A host app would
 * have its own feedback channel.
 */
export const FeedbackButton: React.FunctionComponent<{
  /** Context to file the comment under, so "this is wrong" has a subject. */
  languageTag?: string;
  fontFamily?: string;
}> = ({ languageTag, fontFamily }) => {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [foundFont, setFoundFont] = useState<FoundFont | "">("");
  const [confidence, setConfidence] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"editing" | "sending" | "sent">("editing");
  const [error, setError] = useState<string | undefined>();

  // "How sure are you it's right" only means something once they've said they
  // ended up with a font at all. Asking a person who found nothing how sure they
  // are collects a number nobody can interpret.
  const asksConfidence = foundFont === "yes" || foundFont === "not_sure";

  // Either half is worth sending on its own: the two answers are the
  // measurement, and a written note with no answers is how the first real
  // respondent used this box.
  const hasSomethingToSend = !!foundFont || !!message.trim();

  function close() {
    setOpen(false);
    // Wait for the dialog's own fade-out before resetting, so the text doesn't
    // visibly blank out on the way off screen.
    window.setTimeout(() => {
      setFoundFont("");
      setConfidence("");
      setMessage("");
      setEmail("");
      setState("editing");
      setError(undefined);
    }, 200);
  }

  async function submit() {
    setState("sending");
    setError(undefined);
    try {
      await sendFeedback({
        message: message.trim() || undefined,
        foundFont: foundFont || undefined,
        confidence:
          asksConfidence && confidence ? Number(confidence) : undefined,
        email: email.trim() || undefined,
        languageTag,
        fontFamily,
      });
      setState("sent");
    } catch (e) {
      setState("editing");
      setError(
        // The real error is worth showing: the people trying this demo are
        // colleagues who can tell us what it said.
        e instanceof Error ? e.message : String(e)
      );
    }
  }

  return (
    <>
      <Button
        variant="contained"
        color="secondary"
        onClick={() => setOpen(true)}
        css={css`
          flex-shrink: 0;
          border-radius: 20px;
          padding: 6px 18px;
          font-weight: 600;
          text-transform: none;
          white-space: nowrap;
        `}
      >
        Send feedback to John
      </Button>

      <Dialog open={open} onClose={close} maxWidth="sm" fullWidth>
        <DialogTitle>Thanks for experimenting with me!</DialogTitle>
        <DialogContent>
          {state === "sent" ? (
            <Alert severity="success">
              Thank you — your feedback went through.
            </Alert>
          ) : (
            <>
              {!collectionConfigured && (
                <Alert
                  severity="warning"
                  css={css`
                    margin-bottom: 16px;
                  `}
                >
                  This build has no feedback server configured, so nothing can
                  be sent from here.
                </Alert>
              )}
              {error && (
                <Alert
                  severity="error"
                  css={css`
                    margin-bottom: 16px;
                  `}
                >
                  Could not send: {error}
                </Alert>
              )}

              {/* The measurement, asked before the free text: a person who
                  types a paragraph and then meets two questions tends to skip
                  them, and these two are what an unmoderated test can count. */}
              <FormLabel
                id="found-font-label"
                css={css`
                  display: block;
                  color: ${theme.palette.text.primary};
                  font-weight: 600;
                  font-size: 15px;
                `}
              >
                Did you find a font that works for your language?
              </FormLabel>
              <RadioGroup
                row
                aria-labelledby="found-font-label"
                value={foundFont}
                onChange={(event) =>
                  setFoundFont(event.target.value as FoundFont)
                }
                css={css`
                  margin: 4px 0 8px;
                `}
              >
                <FormControlLabel
                  value="yes"
                  control={<Radio size="small" />}
                  label="Yes"
                  disabled={state === "sending"}
                />
                <FormControlLabel
                  value="no"
                  control={<Radio size="small" />}
                  label="No"
                  disabled={state === "sending"}
                />
                <FormControlLabel
                  value="not_sure"
                  control={<Radio size="small" />}
                  label="Not sure"
                  disabled={state === "sending"}
                />
              </RadioGroup>

              {asksConfidence && (
                <>
                  <FormLabel
                    id="confidence-label"
                    css={css`
                      display: block;
                      color: ${theme.palette.text.primary};
                      font-weight: 600;
                      font-size: 15px;
                    `}
                  >
                    How sure are you that it's right?
                  </FormLabel>
                  <RadioGroup
                    row
                    aria-labelledby="confidence-label"
                    value={confidence}
                    onChange={(event) => setConfidence(event.target.value)}
                    css={css`
                      margin: 4px 0 0;
                    `}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <FormControlLabel
                        key={n}
                        value={String(n)}
                        control={<Radio size="small" />}
                        label={String(n)}
                        disabled={state === "sending"}
                      />
                    ))}
                  </RadioGroup>
                  <Typography
                    variant="caption"
                    css={css`
                      display: block;
                      margin-bottom: 8px;
                      color: ${theme.palette.text.secondary};
                    `}
                  >
                    1 = just guessing, 5 = certain
                  </Typography>
                </>
              )}

              <TextField
                fullWidth
                multiline
                minRows={4}
                label="What got in your way?"
                helperText="Or anything else you'd like to tell John."
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                disabled={state === "sending"}
                css={css`
                  margin-top: 8px;
                `}
              />
              <TextField
                fullWidth
                type="email"
                label="Email (optional)"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={state === "sending"}
                css={css`
                  margin-top: 16px;
                `}
              />
            </>
          )}
        </DialogContent>
        <DialogActions>
          {state === "sent" ? (
            <Button variant="contained" onClick={close}>
              Close
            </Button>
          ) : (
            <>
              <Button onClick={close} disabled={state === "sending"}>
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={submit}
                disabled={
                  !hasSomethingToSend ||
                  state === "sending" ||
                  !collectionConfigured
                }
              >
                {state === "sending" ? "Sending…" : "Send"}
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
};
