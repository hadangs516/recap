# 되새김 (Recap)

Paste a passage you just studied. Recap turns it into questions, then asks them again right before
you would forget.

Built for **Teens in AI Global Challenge 2027** — track: *AI for Education & Access to Learning*.

- Live: https://hadangs516.github.io/recap/
- Demo video (2:16): [demo/recap-demo.mp4](demo/recap-demo.mp4)

## Why

Re-reading feels like studying and is one of the weakest ways to remember. What works is being asked,
getting it wrong, seeing the exact sentence you missed, and meeting that sentence again later. Making
those questions by hand is the part nobody does at 11 p.m. before an exam.

Recap does that part: it reads the section, decides which sentences carry the content, blanks one
word in each, and schedules the card with a forgetting curve.

## How the AI works

1. **Sentence split** — punctuation and line breaks, fragments under 8 characters dropped.
2. **Importance** — TF-IDF over the passage, divided by √(sentence length) so long sentences do not
   win by size; the opening sentence, sentences containing numbers, and sentences with causal or
   definition cues (원인·결과·의미·핵심) get a multiplier.
3. **Key term** — Korean particles are peeled off (`광합성은` → `광합성`) so the same noun is counted
   once across the passage; verbs and adverbs are dropped; the most frequent content noun in the
   best sentences becomes the answer.
4. **Distractors** — the other frequent nouns, filtered to within ±3 characters of the answer so the
   choice cannot be made by length alone.
5. **Scheduling** — an SM-2 variant: a miss resets the card to ten minutes, correct answers go
   1 day → 3 days → interval × ease, with ease clamped to 1.3–2.6.
6. **Retention** — `R = exp(−days / (interval × ease × 0.8))` per card, averaged for the deck.

No model API, no account, no server: everything runs in the browser and the deck is stored in
`localStorage` on the device. A "이 기기 기록 지우기" button removes it, and the deck exports to JSON.

## Tests

    node tests/engine.test.js          # 12 model tests
    python3 tests/test_app.py          # 15 checks against the real page in Chromium

Model: split rules, deterministic ranking, particle handling, blank placement, four distinct
options, repeated answers, SM-2 intervals and ease floor, retention decay, due selection, near-miss
typo detection. Page: paste → generate → wrong answer → reschedule → correct answer → finish →
review queue → stats → reload persistence → 360 px layout → clean console.

## Credits

Design, model and code: 한지유 (Jiyu Han), 2026. AI assistants (Claude, GPT) helped with ideation,
code review and the English script; the scoring, the particle stripping and the scheduling were
checked line by line and covered by the tests above.
