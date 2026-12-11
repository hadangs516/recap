# 되새김 (Recap)

Paste a passage you just studied. Recap turns it into questions, then asks them again right before
you would forget.

Built for **Teens in AI Global Challenge 2027** — track: *AI for Education & Access to Learning*.

- Live: https://hadangs516.github.io/recap/ · English: https://hadangs516.github.io/recap/?lang=en
- Demo video (2:16): [demo/recap-demo.mp4](demo/recap-demo.mp4)

## Why

Re-reading feels like studying and is one of the weakest ways to remember. What works is being asked,
getting it wrong, seeing the exact sentence you missed, and meeting that sentence again later. Making
those questions by hand is the part nobody does at 11 p.m. before an exam.

Recap does that part: it reads the section, decides which sentences carry the content, blanks one
word in each, and schedules the card with a forgetting curve.

## How the AI works

Recap uses classical natural-language processing that runs entirely in the browser — no language
model, no API, no server.

1. **Sentence split** — punctuation and line breaks, fragments under 8 characters dropped.
2. **Importance** — TF-IDF over the passage, divided by √(sentence length) so long sentences do not
   win by size; the opening sentence, sentences containing numbers, and sentences with causal or
   definition cues (원인·결과·의미·핵심) get a multiplier.
3. **Key term** — Korean particles are peeled off (`광합성은` → `광합성`) so the same noun is counted
   once. A word can only become an answer if the passage shows it at least once with a noun-only
   ending (은·을·의·에서·이라 …), so verbs and adjectives such as 이끌고 or 일정한 never become
   blanks. In English a word must follow an article or a preposition.
4. **Distractors** — the same kind of word as the answer (a year for a year), close in length, taken
   from the sentences around the question and rotated per question, so the four options change from
   card to card and cannot be answered by elimination.
5. **Answering** — a multiple-choice miss is always a miss, even one character off; the source
   sentence is shown so the student can judge an ambiguous blank for themselves.
6. **Scheduling** — an SM-2 variant: a wrong choice resets the card to ten minutes, correct answers
   go 1 day → 3 days → interval × ease, with ease clamped to 1.3–2.6.
7. **Retention** — `R = exp(−days / (interval × ease × 0.8))` per card, averaged for the deck.
8. **Offline** — a service worker caches the page, engine and styles after the first visit and answers
   from the network first, so an update is not stuck behind an old cache; the deck stays in
   `localStorage` on the device.

No account and no analytics: a "이 기기 기록 지우기" button removes the deck, and it exports to JSON.

## English

The page opens in Korean with a **English** button in the header (`?lang=en` in the address switches
it directly), including an English sample passage.

## Tests

    node tests/engine.test.js          # 17 model tests
    python3 tests/test_app.py          # page checks against the real page in Chromium

Model: split rules, deterministic ranking, particle handling, blank placement, four distinct options,
that verbs and adjectives never become answers or options, that a year is answered among years and a
deck does not reuse one option set, English function words and case-only duplicates, a multiple-choice
miss staying a miss, SM-2 intervals with the ease band 1.3–2.6, retention decay, due selection. Page:
paste → generate → wrong answer → reschedule → correct answer → finish → review queue → stats →
reload persistence → 360 px layout → clean console.

## Credits

Design, model and code: 한지유 (Jiyu Han), 2026. AI assistants (Claude, GPT) helped with ideation,
code review and the English script; the scoring, the particle stripping and the scheduling were
checked line by line and covered by the tests above.
