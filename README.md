# ጉዳይ ገዳይ / Guday Geday

Voice-first Amharic help with kebele paperwork. One app, four features, three of
which a resident can use before ever leaving the house:

| Feature | Route | Tier | What it does |
| --- | --- | --- | --- |
| Voice assistant | `/assistant` | Free | Amharic Q&A on kebele procedures, grounded in a knowledge base |
| Document reader | `/reader` | Free | Photograph an ID/letter, get it explained in plain Amharic |
| E-form filler | `/forms` | Paid | Fill a kebele form at home, pay, print it ready to submit |
| Errand hiring | `/errands` | Paid | Send a vetted runner to queue at the office for you |
| Runner dashboard | `/runner` | — | Internal page for the vetted runner pool |

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:3000. **No API keys are needed** — every external service
returns a mocked response by default, and the whole flow works end to end.

## Mock-first, by design

Nothing in the app calls a vendor SDK directly. Every integration lives in
`src/lib/integrations/` behind one function that checks a flag:

```
addis-ai.ts        model inference (assistant, doc summaries, field help)
whisperflow.ts     speech to text
elevenlabs.ts      text to speech (mock reads text with the browser voice)
google-vision.ts   OCR, Amharic + Latin (mock serves realistic fixtures)
tesseract-fallback.ts  free/offline OCR seam, not yet installed
telebirr.ts        payments and escrow state machine
africas-talking.ts SMS notifications
```

Copy `.env.example` to `.env.local` and flip services on as keys arrive:

```env
USE_REAL_APIS=false      # master switch
USE_REAL_VISION=true     # or turn on one service at a time
GOOGLE_VISION_API_KEY=...
```

The mocked responses are not placeholder text. The assistant's mock answer is
the deterministic answer assembled from the knowledge base, and OCR mocks are
real-looking Amharic documents — so mock mode is demonstrable, and the switch to
live keys changes one env var, not any caller.

## How wrong answers are prevented

Wrong document lists and invented fees are the failure mode that would make this
app harmful, so the model is boxed in:

1. `src/lib/rag.ts` retrieves matching services/documents from the knowledge
   base using the alias lists (built for how people actually speak, including
   informal Amharic and partial phrases).
2. If nothing is retrieved, **the model is never called** — the user gets an
   explicit "I don't know, ask at your kebele" instead.
3. If something is retrieved, the model receives only that context and a system
   prompt (`src/prompts/index.ts`) forbidding it from stating any fee, timeline,
   or document not present in the context.
4. If the live model call fails, the answer falls back to the deterministic
   knowledge-base answer rather than erroring out.
5. Fees are never quoted: the knowledge base does not record amounts, so every
   answer ends with a "confirm the current fee at the office" caveat.

The document reader is deterministic in the same spirit: fields are extracted by
label-driven regexes (`src/lib/reader/extract.ts`), never guessed by a model, and
anything unreadable is flagged rather than filled in.

## Knowledge base

`data/kebele_services_kb.json` — 16 services and 17 document types, each with
English and Amharic names plus alias lists for retrieval.

English fields are ground truth; the Amharic strings are **draft translations
that still need native-speaker review** before a public demo. The same applies to
the Amharic UI strings in `src/`.

## Architecture

```
data/                     knowledge base JSON
src/app/                  pages (mobile-first) and API route handlers
src/components/           UI primitives, nav, language provider
src/lib/kb.ts             knowledge base accessors
src/lib/rag.ts            retrieval + grounded answer assembly
src/lib/integrations/     one file per external service, mock or live
src/lib/reader/           OCR field extraction and flagging
src/lib/forms/catalog.ts  the form library and their fields
src/lib/errands/          vetted runner pool, status labels
src/lib/db/store.ts       dev storage: JSON file + uploads under .data/
src/prompts/index.ts      every model prompt
supabase/migrations/      SQL matching the store's shape
```

Storage is a local JSON file (`.data/db.json`) plus an uploads folder, with the
same shape as the Supabase tables in `supabase/migrations/0001_init.sql`.
Switching backends means reimplementing `src/lib/db/store.ts`.

## Payments and escrow

`telebirr.ts` runs the same state machine in mock and live mode:

```
form PDF:   initiate -> pending -> confirm -> captured
errand:     initiate -> pending -> confirm -> held -> capture -> captured
                                            -> refund -> refunded
```

A runner cannot see a task until its escrow is `held`, and the money is only
captured when the user confirms the job is done. Amounts always come from the
server (form catalog or task record), never from the request body.

## Forms: prepare and print, not e-submit

There is no public kebele API to submit into, so the app deliberately stops at
"perfectly prepared paperwork". `/forms/[id]/print` renders a print-ready sheet
that the browser can save as PDF — the printout states plainly that it is a
request form, not an official document, until signed and stamped at the office.

Printing via the browser rather than generating a PDF server-side is deliberate:
Amharic in `pdf-lib` requires embedding an Ethiopic font, and the browser already
has one. `pdf-lib` is installed for the upgrade path once real form templates and
a font file are available.

## Demo script (about three minutes)

1. `/assistant` — ask "መታወቂያዬ ጠፋብኝ ምን ማድረግ አለብኝ?" by voice. Note the sources
   shown under the answer, and that it never quotes a fee.
2. Ask something outside the knowledge base to show the refusal.
3. `/reader` — upload a photo named `id.jpg` to get the ID fixture. Show the
   expiry warning and the editable OCR text.
4. `/forms` — start the residence certificate form; name/ID/address arrive
   prefilled from the document. Pay with the mock Telebirr sheet, then print.
5. `/errands` — post a task with that form attached and fund the escrow.
6. `/runner` — accept as Dawit, start, mark done with a photo.
7. Back on the task, confirm — the escrow releases and the SMS outbox shows what
   both sides were notified of.

## Known limits

- Amharic strings need native-speaker review (knowledge base and UI).
- Dates are treated as Gregorian `dd/mm/yyyy`; Ethiopian-calendar conversion is
  not implemented.
- No real auth: the browser generates an id kept in `localStorage` and sent as
  `x-kn-user`. Supabase phone OTP replaces this.
- `/api/files/*` serves uploads without per-user scoping — fine for a local dev
  store, must become signed Supabase Storage URLs before real IDs are stored.
- The runner pool is a hardcoded list in `src/lib/errands/runners.ts`; vetting is
  an operational task, not a feature.
- No in-app chat, GPS tracking, or ratings — a phone call per task is enough at
  this size.
- Multi-page PDF stitching and handwriting recognition are out of scope.
