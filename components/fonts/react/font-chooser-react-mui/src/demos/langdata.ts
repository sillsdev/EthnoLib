/**
 * The demo's client for the Ethnolib-Support database: community claims about
 * writing systems — alphabets, sample texts, fonts that work — with evidence
 * (who said so, citing what) and endorsements (who agrees). The schema, and
 * the reasoning behind it, live in supporting-data/sql/create-tables.sql at
 * the repo root; the README beside it explains the model.
 *
 * A separate Supabase project from the demo telemetry, with its own keys: this
 * data is meant to outlive the demo. Same plain-fetch approach as
 * collection.ts, and the same accepted cost — the anon key is public, so
 * anyone can post junk, and the policies decide what it can do (here: insert
 * anywhere, read everything but person emails).
 *
 * Writes are GET-then-POST find-or-create. Two people submitting the same
 * alphabet must land on ONE alphabet row with two evidence rows, so a
 * submission first looks for its value row by a normalized key. A lost race
 * shows up as a 409 from the unique index, answered by looking the row up
 * again. Volume is a trickle; none of this needs to be airtight.
 */

import { collectionSource, sessionId } from "./collection";

const LANGDATA_URL = import.meta.env.VITE_ETHNOLIB_SUPPORT_URL as
  | string
  | undefined;
const LANGDATA_ANON_KEY = import.meta.env.VITE_ETHNOLIB_SUPPORT_ANON_KEY as
  | string
  | undefined;

/** Off without keys, same convention as collectionConfigured. */
export const langdataConfigured = !!(LANGDATA_URL && LANGDATA_ANON_KEY);

export interface ClaimProvenance {
  /** Who is telling us — unverified, only ever used to follow up. */
  submitterEmail?: string;
  submitterName?: string;
  /** What they are citing, if anything. Neither = their own knowledge. */
  sourceName?: string;
  sourceUrl?: string;
  /** Anything that makes the evidence readable later. */
  details?: string;
  /** Which orthography, when several share a script: "1979 reform". */
  orthographyLabel?: string;
}

function headers(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    apikey: LANGDATA_ANON_KEY as string,
    Authorization: `Bearer ${LANGDATA_ANON_KEY}`,
  };
}

async function getRows<T>(pathAndQuery: string): Promise<T[]> {
  const response = await fetch(`${LANGDATA_URL}/rest/v1/${pathAndQuery}`, {
    headers: headers(),
  });
  if (!response.ok) {
    throw new Error(
      `langdata read failed: ${response.status} ${await response.text()}`
    );
  }
  return (await response.json()) as T[];
}

/**
 * Insert one row and return it. Returns undefined on a 409, which is a lost
 * find-or-create race: someone inserted the same identity between our GET and
 * our POST, and the caller's answer is to GET again.
 */
async function insertRow<T>(
  table: string,
  row: Record<string, unknown>
): Promise<T | undefined> {
  // Ask for only the id back. Returning the whole row would make PostgREST
  // read every column, and on `person` the email column is deliberately not
  // readable — the insert itself would 401.
  const response = await fetch(`${LANGDATA_URL}/rest/v1/${table}?select=id`, {
    method: "POST",
    headers: {
      ...headers(),
      Prefer: "return=representation",
    },
    body: JSON.stringify(row),
  });
  if (response.status === 409) return undefined;
  if (!response.ok) {
    throw new Error(
      `langdata ${table} insert failed: ${response.status} ${await response.text()}`
    );
  }
  const rows = (await response.json()) as T[];
  return rows[0];
}

interface IdRow {
  id: number;
}

/** find-or-create, retrying the find once after a lost race's 409. */
async function ensureRow(
  table: string,
  findQuery: string,
  row: Record<string, unknown>
): Promise<number> {
  const found = await getRows<IdRow>(`${table}?select=id&${findQuery}`);
  if (found.length > 0) return found[0].id;
  const inserted = await insertRow<IdRow>(table, row);
  if (inserted) return inserted.id;
  const again = await getRows<IdRow>(`${table}?select=id&${findQuery}`);
  if (again.length > 0) return again[0].id;
  throw new Error(`langdata ${table}: conflict on insert but no row to find`);
}

const q = encodeURIComponent;

/**
 * The identity of an alphabet claim: NFC, entries sorted, single-spaced. Sorted
 * because the same inventory in a different order is the same claim; NOT
 * case-folded, because whether uppercase forms are listed is itself
 * information. Must match what langdata-tables.sql says about characters_key.
 */
export function alphabetKey(characters: string): string {
  return characters.normalize("NFC").split(/\s+/).filter(Boolean).sort().join(" ");
}

/** The identity of a sample text: NFC, whitespace collapsed, trimmed. */
export function textKey(text: string): string {
  return text.normalize("NFC").replace(/\s+/g, " ").trim();
}

/**
 * A claim is about a writing system, not a language, so the tag must say which
 * script — 'sr-Cyrl', never 'sr'. The database enforces the same rule.
 */
export function tagHasScript(bcp47: string): boolean {
  return /-[A-Za-z]{4}(-|$)/.test(bcp47);
}

async function ensureLanguage(bcp47: string, name?: string): Promise<number> {
  const tag = bcp47.trim();
  if (!tagHasScript(tag)) {
    throw new Error(
      `langdata: '${tag}' names a language, not a writing system — a script subtag is required`
    );
  }
  // The unique index matches case-insensitively; so must the find. Tags hold
  // only letters, digits and hyphens, so the ilike pattern needs no escaping.
  return ensureRow("language", `bcp47=ilike.${q(tag)}`, {
    bcp47: tag,
    name: name?.trim() || null,
  });
}

/**
 * The person and source rows for one piece of evidence. A person row is
 * inserted every time rather than looked up — finding one by email would need
 * the email column to be readable, which it deliberately is not. Duplicate
 * person rows per email are tolerated and merged at read time. Sources ARE
 * deduped, by URL, when they have one.
 */
async function evidenceParties(
  provenance: ClaimProvenance | undefined
): Promise<{ contributor_id: number | null; source_id: number | null }> {
  let contributor_id: number | null = null;
  const email = provenance?.submitterEmail?.trim();
  const personName = provenance?.submitterName?.trim();
  if (email || personName) {
    const person = await insertRow<IdRow>("person", {
      email: email || null,
      name: personName || null,
    });
    contributor_id = person?.id ?? null;
  }

  let source_id: number | null = null;
  const sourceName = provenance?.sourceName?.trim();
  const sourceUrl = provenance?.sourceUrl?.trim();
  if (sourceUrl) {
    source_id = await ensureRow("source", `url=eq.${q(sourceUrl)}`, {
      title: sourceName || null,
      url: sourceUrl,
    });
  } else if (sourceName) {
    const source = await insertRow<IdRow>("source", {
      title: sourceName,
    });
    source_id = source?.id ?? null;
  }

  return { contributor_id, source_id };
}

function evidenceCommon(provenance?: ClaimProvenance) {
  return {
    details: provenance?.details?.trim() || null,
    submitted_via: collectionSource(),
    session_id: sessionId(),
  };
}

async function submitAlphabetClaimNow(
  bcp47: string,
  characters: string,
  provenance?: ClaimProvenance,
  languageName?: string
): Promise<void> {
  if (!langdataConfigured) {
    throw new Error("Language data collection is not configured for this build.");
  }
  const trimmed = characters.trim();
  if (!trimmed) return;
  const language_id = await ensureLanguage(bcp47, languageName);
  const key = alphabetKey(trimmed);
  const alphabet_id = await ensureRow(
    "alphabet",
    `language_id=eq.${language_id}&characters_key=eq.${q(key)}`,
    {
      language_id,
      characters: trimmed,
      characters_key: key,
      orthography_label: provenance?.orthographyLabel?.trim() || null,
    }
  );
  const parties = await evidenceParties(provenance);
  await insertRow("alphabet_evidence", {
    alphabet_id,
    ...parties,
    ...evidenceCommon(provenance),
  });
}

/**
 * Fire-and-forget, like reportLanguageTried: the gate's user is trying to get
 * a font, and our data gathering must never interrupt that or show an error.
 * For a UI where the person is deliberately contributing and waiting to hear
 * it landed, await submitAlphabetClaimRecorded instead.
 */
export function submitAlphabetClaim(
  bcp47: string,
  characters: string,
  provenance?: ClaimProvenance,
  languageName?: string
): void {
  if (!langdataConfigured) return;
  void submitAlphabetClaimNow(bcp47, characters, provenance, languageName).catch(
    (error) => {
      console.warn("[demo] could not record alphabet claim", error);
    }
  );
}

export const submitAlphabetClaimRecorded = submitAlphabetClaimNow;

/** Awaited, like sendFeedback: the caller shows what happened. */
export async function submitSampleTextClaim(
  bcp47: string,
  text: string,
  provenance?: ClaimProvenance,
  languageName?: string
): Promise<void> {
  if (!langdataConfigured) {
    throw new Error("Language data collection is not configured for this build.");
  }
  const trimmed = text.trim();
  if (!trimmed) return;
  const language_id = await ensureLanguage(bcp47, languageName);
  const key = textKey(trimmed);
  const sample_text_id = await ensureRow(
    "sample_text",
    `language_id=eq.${language_id}&text_key=eq.${q(key)}`,
    {
      language_id,
      text: trimmed,
      text_key: key,
      orthography_label: provenance?.orthographyLabel?.trim() || null,
    }
  );
  const parties = await evidenceParties(provenance);
  await insertRow("sample_text_evidence", {
    sample_text_id,
    ...parties,
    ...evidenceCommon(provenance),
  });
}

/** "This font works for this writing system." Awaited, like sendFeedback. */
export async function submitFontClaim(
  bcp47: string,
  familyName: string,
  provenance?: ClaimProvenance,
  languageName?: string
): Promise<void> {
  if (!langdataConfigured) {
    throw new Error("Language data collection is not configured for this build.");
  }
  const family = familyName.trim();
  if (!family) return;
  const language_id = await ensureLanguage(bcp47, languageName);
  const font_id = await ensureRow(
    "font",
    `family_name=ilike.${q(family.replace(/([%_\\])/g, "\\$1"))}`,
    { family_name: family }
  );
  const font_support_id = await ensureRow(
    "font_support",
    `language_id=eq.${language_id}&font_id=eq.${font_id}`,
    {
      language_id,
      font_id,
      details: provenance?.details?.trim() || null,
    }
  );
  const parties = await evidenceParties(provenance);
  await insertRow("font_support_evidence", {
    font_support_id,
    ...parties,
    ...evidenceCommon(provenance),
  });
}

export type ClaimKind = "alphabet" | "sample_text" | "font_support";

/**
 * A person's judgement of a claim that already exists. The person is inserted
 * fresh each time (see evidenceParties for why); tallies count each person
 * row's latest stance once.
 */
export async function submitEndorsement(
  kind: ClaimKind,
  claimId: number,
  reviewerEmail: string,
  stance: "endorse" | "dispute",
  comment?: string,
  reviewerName?: string
): Promise<void> {
  if (!langdataConfigured) {
    throw new Error("Language data collection is not configured for this build.");
  }
  const email = reviewerEmail.trim();
  if (!email) {
    throw new Error("An endorsement needs an email to be worth counting.");
  }
  const person = await insertRow<IdRow>("person", {
    email,
    name: reviewerName?.trim() || null,
  });
  if (!person) throw new Error("langdata person insert conflicted unexpectedly");
  await insertRow(`${kind}_endorsement`, {
    [`${kind}_id`]: claimId,
    person_id: person.id,
    stance,
    comment: comment?.trim() || null,
    submitted_via: collectionSource(),
    session_id: sessionId(),
  });
}
