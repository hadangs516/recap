## The problem

I am a first-year high-school student in Pohang, Korea. In the week before finals I re-read the same pages four times and still missed the one word the exam asked for. Re-reading feels like studying, but retrieval works better: being asked, getting it wrong, seeing the sentence you missed, and meeting it again before you forget. The hard part is making the questions. A teacher with 30 students cannot write them for every section, and at 11 p.m. neither can I. Apps that do it with a large language model usually need an account, a connection and often a subscription.

## What it does

1. Paste a textbook section, lecture notes or an article, in Korean or English.
2. Recap finds the sentences that carry the content and blanks one key noun in each.
3. You choose from four options; a wrong choice shows the source sentence and brings the card back in ten minutes.
4. Right answers move the card to 1 day, 3 days, then further, scaled by how easily that card comes back to you.
5. A retention estimate per card shows which part is slipping, not how long you sat at the desk.

## How the AI works

Recap uses classical natural-language processing that runs entirely in the browser, with no language model and no server.

- Sentence importance: TF-IDF inside the passage, divided by the square root of sentence length so long sentences do not win by size; opening sentences, sentences with numbers and cause-or-definition sentences get extra weight.
- Korean-aware nouns: Korean attaches particles to nouns (광합성은, 광합성의, 광합성에는), so Recap peels them off before counting.
- A word becomes an answer only if the passage shows it at least once with a noun-only ending, so verbs and adjectives never become blanks; in English, a word must follow an article or preposition.
- Distractors: the same kind of word as the answer (a year for a year), close in length, taken from the sentences around the question and rotated per question, so you cannot answer by elimination.
- Scheduling: an SM-2 variant with ease kept between 1.3 and 2.6, so one lucky answer cannot push a card a month away.
- Retention: R = exp(-days / (interval x ease x 0.8)) per card.

The same passage always gives the same questions, so a teacher can check what the tool will ask before sharing it. 17 automated tests cover sentence splitting, noun detection, distractor choice, scheduling and retention.

## Ethics and what could go wrong

- It cannot invent facts: every answer is a word from the passage the student pasted, and every feedback screen shows the sentence it came from. The failure mode is a weak question, not a false fact.
- A blank can be ambiguous: if two words fit, the student is marked wrong. The source sentence is always shown so the student can judge for themselves.
- No data leaves the device: no account, no analytics, no network calls after the page loads. The deck lives in localStorage, a delete button removes it, and JSON export takes it with you.
- Language limits: the noun rules are strongest in Korean. English works but yields fewer questions from short passages, and I say so on the page.
- It does not replace a teacher: a deck built from a bad summary will ask about a bad summary.

## Social impact

After the first visit Recap works offline, so it runs on a cheap phone, on a bus or in a classroom without Wi-Fi. It makes retrieval practice free for students who cannot pay for tutoring or subscriptions (SDG 4 Quality Education, SDG 10 Reduced Inequalities).

## What's next

- Typed answers from the second review on, so recall gets harder as a card gets easier.
- Import a whole chapter and split it into lesson-sized decks.
- A teacher view that shows which questions a class misses most, with no student names.

## Team

Jiyu Han (한지유), solo, Pohang, Korea. Plain HTML, CSS and JavaScript, no framework, no build step, no dependencies. AI assistants helped with ideation, code review and English wording; the scoring, noun rules and scheduling were checked line by line and are covered by the tests.
