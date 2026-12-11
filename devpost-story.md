# 되새김 (Recap)

## The problem

I am a first-year high-school student in Pohang, Korea. In the week before finals I re-read the same
pages four times and still missed the one word the exam asked for. Re-reading feels like studying,
but it is one of the least effective ways to remember anything. What works is retrieval: being asked,
getting it wrong, seeing the sentence you actually missed, and meeting it again right before you
would forget.

The reason nobody does it is the price of making the questions. A teacher with 30 students cannot
write cloze questions for every section, and at 11 p.m. neither can I. Paid apps do it with an LLM,
which needs a subscription, a network connection and a key — three things a public-school student in
Korea does not reliably have at 11 p.m.

Recap removes that price. Paste the section, and the passage becomes a deck of questions you can
answer and review, with no account, no server and no API key.

## What it does

1. **Paste** a textbook section, lecture notes or an article.
2. Recap **finds the sentences that carry the content** and blanks one key word in each.
3. You answer with **four choices**. A wrong answer shows the source sentence, not just the word, and
   the card comes back in ten minutes.
4. Correct answers move the card to **1 day → 3 days → wider**, scaled by how easily that card comes
   back to you.
5. A **retention estimate** per deck shows which section is actually slipping instead of how many
   minutes you sat at the desk.

## Track

**AI for Education & Access to Learning.** The tool exists to make retrieval practice free and
offline for students who cannot buy a subscription.

## How the AI works

- **Sentence importance** — TF-IDF computed inside the passage, divided by √(sentence length) so long
  sentences do not win by size; the opening sentence, sentences containing numbers, and sentences
  with causal or definition cues (원인·결과·의미·핵심) get a multiplier.
- **Korean-aware key terms** — Korean attaches particles to nouns (`광합성은`, `광합성의`,
  `광합성에는`), so a naive count treats one concept as three. Recap peels the particle off before
  counting, drops verb and adverb endings, and keeps the most frequent content noun as the answer.
- **Distractors** — other frequent nouns, filtered to within ±3 characters of the answer, so a student
  cannot pick the right one by length or by which option "looks scientific".
- **Scheduling** — an SM-2 variant: a miss resets the card to ten minutes, a correct answer goes
  1 day → 3 days → interval × ease, with ease clamped between 1.3 and 2.6 so one lucky answer cannot
  push a card a month out.
- **Retention** — `R = exp(−days / (interval × ease × 0.8))` per card, averaged per deck.

Everything is deterministic: the same passage always produces the same questions, so a teacher can
check what the tool will ask before handing it to a class.

## Ethics and what could go wrong

- **The tool cannot invent content.** Because the answers come from the passage the student pasted,
  it cannot produce a confidently wrong fact the way a generative model can. The failure mode is a
  *bad question*, not a *false fact* — which is why every answer shows the sentence it came from.
- **A blank can be ambiguous.** If two words fit, the student is marked wrong even when the meaning is
  right. Mitigation: the source sentence is always shown, and near-misses (one or two characters off)
  are treated as a partial success (ease 3) instead of a failure.
- **No data leaves the device.** No account, no network calls, no analytics. The deck lives in
  `localStorage`; the "이 기기 기록 지우기" button removes it and JSON export takes it with you.
  This matters in a classroom where students should not have to hand over an email address to study.
- **Korean-first tokenization.** The particle rules are Korean-specific; for English text the
  tokenizer degrades to whitespace splitting and the results are weaker. That is a stated limit, not
  a hidden one.
- **It does not replace a teacher.** A deck built from a bad summary will ask about a bad summary.

## Social impact

Free, offline, and light enough for a low-end phone. It works during a commute or in a classroom with
no Wi-Fi, in a country where private tutoring costs more per month than many families can spare
(SDG 4, quality education; SDG 10, reduced inequality in access to study tools).

## What's next

- Answer input as typing as well as multiple choice, so recall is harder before it is easier.
- Import a whole chapter and split it into lecture-sized decks.
- A teacher view that shows which questions a class misses most — the same data, aggregated, with no
  student names.

## Team

Jiyu Han (한지유), solo. Pohang, Korea. Built with plain HTML, CSS and JavaScript; no framework, no
build step, no dependencies.
