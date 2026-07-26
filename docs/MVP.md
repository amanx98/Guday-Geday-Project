# ጉዳይ ገዳይ / Guday Geday — MVP spec and status

## Stack

| Concern | Choice | Status |
| --- | --- | --- |
| Model inference | Addis AI infra | Wrapped, mocked by default |
| Speech to text | Whisperflow | Wrapped, mocked by default |
| Text to speech | ElevenLabs | Wrapped; mock uses the browser voice |
| OCR | Google Cloud Vision (Amharic + Latin) | Wrapped with fixtures; Tesseract seam left open |
| Payments | Telebirr | Full state machine, mocked by default |
| Backend / DB / storage | Supabase | SQL written; dev runs on a local JSON store |
| Print output | Browser print to PDF | Done; `pdf-lib` reserved for templated PDFs |
| SMS | Africa's Talking | Wrapped, logged to an outbox in both modes |

Mock-mode pattern: every integration point sits behind one function with a
hardcoded response as the default, switched by `USE_REAL_APIS=true` (or a
per-service flag). Swapping in a real key is a five-minute change, not a rebuild.

## Product shape

| Tier | Feature | Status |
| --- | --- | --- |
| Free | Voice-first Amharic assistant, RAG-grounded | Built (`/assistant`) |
| Free | Document reader | Built (`/reader`) |
| Paid | E-form filler | Built (`/forms`), generate-and-print only |
| Paid | Errand hiring | Built (`/errands`, `/runner`), manual runner pool |

Free tier is the funnel; the paid tiers are the monetization path.

## Feature 1 — Voice assistant (free)

Amharic Q&A on kebele paperwork. Pipeline: Whisperflow (STT) → retrieval over the
knowledge base → Addis AI → ElevenLabs (TTS).

The anti-hallucination layer is the point: retrieval happens first, and if
nothing matches, the model is never called. Wrong document lists and invented
fees are the failure mode, so the knowledge base records no fee amounts and every
answer carries a "confirm at the office" caveat.

## Feature 2 — Document reader (free)

Upload a photo or PDF; get back what the document is, what it says, and what to
do next, in plain Amharic.

- Camera/gallery or PDF upload
- OCR extraction, Amharic + Latin
- Document type classified against the knowledge base
- Actionable flags: expiry passed or approaching, blank signature line, missing
  stamp, unreadable fields, no ID number found
- Extracted text shown and editable, so a bad read is corrected before anything
  downstream consumes it

Out of scope: multi-page stitching, handwriting beyond default OCR, output in
languages other than Amharic/English.

## Feature 3 — E-form filler (paid)

Digitizes kebele paper forms: fill at home, produce a print-ready version.

There is no public kebele API to submit into, so this is "prepare the form
perfectly, then hand off", not "submit electronically". The printout says so.

- Three forms: residence certificate, ID renewal, family certificate
- Guided fill, one field at a time, Amharic, with per-field explanations from the
  same grounded context, and voice dictation per field
- Autofill from a document read earlier (name, ID number, date of birth, address)
- Telebirr paywall before the printable form is released

Out of scope: true e-submission, digital signatures, more form types.

## Feature 4 — Errand hiring (paid)

Connects a resident to someone who physically goes to the kebele, using the
documents and forms from features 2 and 3.

- Post a task: what's needed, which office, attached documents, a price
- Manually vetted runner pool — no open signup, deliberately
- Runner flow: accept → in progress → done with a photo
- Telebirr escrow: held on payment, captured only when the user confirms
- SMS pings on accept and completion

Out of scope: open runner signup, in-app chat, GPS tracking, ratings.

## Build order followed

1. Document reader — smallest scope, free tier, and feature 3 depends on it.
2. E-form filler, generate-and-print.
3. Telebirr, wired once there was a real paid feature to gate.
4. Errand hiring, last, since it needs a vetted pool and the earlier outputs.

The voice assistant was built alongside, since it shares the retrieval layer.

## Open items before a public demo

- Native-speaker review of every Amharic string (knowledge base and UI).
- Real auth (Supabase phone OTP) replacing the `x-kn-user` header.
- Signed storage URLs instead of the open `/api/files/*` dev route.
- Ethiopian-calendar date handling.
- Confirm with a real kebele whether any office accepts a printed form prepared
  this way, and whether the three chosen forms match their current paperwork.
