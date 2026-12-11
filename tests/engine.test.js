const assert = require('node:assert');
const R = require('../engine.js');

let n = 0;
function test(name, fn) {
  try { fn(); n++; console.log('PASS ' + name); }
  catch (e) { console.error('FAIL ' + name + ' — ' + e.message); process.exitCode = 1; }
}

const SAMPLE = `광합성은 식물이 빛 에너지를 이용해 양분을 만드는 과정이다. 식물은 잎의 엽록체에서 빛을 흡수한다. 엽록체 안의 엽록소가 빛 에너지를 화학 에너지로 바꾼다.
광합성에는 이산화탄소와 물이 필요하다. 식물은 기공을 통해 이산화탄소를 받아들인다. 광합성의 결과로 산소와 포도당이 만들어진다.
낮에는 광합성이 호흡보다 활발하지만 밤에는 광합성이 멈춘다. 그래서 밤에는 식물도 산소를 소비한다. 온도가 너무 높으면 기공이 닫혀 광합성 효율이 떨어진다.`;

test('sentences split on punctuation and newlines, short fragments dropped', () => {
  const s = R.splitSentences('짧다. 광합성은 식물이 빛을 이용하는 과정이다. 두 번째 문장도 충분히 길다!\n세 번째 줄도 문장으로 처리된다.');
  assert.equal(s.length, 3, JSON.stringify(s));
  assert.ok(s.every(x => x.length >= 8));
});

test('every sentence gets a score and ranking is deterministic', () => {
  const s = R.splitSentences(SAMPLE);
  const a = R.sentenceScores(s);
  const b = R.sentenceScores(s);
  assert.equal(a.length, s.length);
  assert.deepEqual(a.map(x => x.index), b.map(x => x.index));
  assert.ok(a.every(x => x.score > 0));
});

test('terms that appear across sentences outrank one-offs', () => {
  const s = R.splitSentences(SAMPLE);
  const top = R.candidateTerms(s)[0];
  assert.equal(top.term, '광합성', top.term);
});

test('blankOut blanks exactly one whole word and keeps the rest', () => {
  const b = R.blankOut('식물은 잎의 엽록체에서 빛을 흡수한다.', '엽록체에서');
  assert.ok(b && b.prompt.includes('_____'));
  assert.equal(b.answer, '엽록체에서');
  assert.ok(!b.prompt.includes('엽록체에서'));
  assert.equal(R.blankOut('아무 관련 없는 문장입니다.', '광합성'), null);
});

test('questions have a blank, an answer that came from the sentence, and 4 choices', () => {
  const qs = R.makeQuestions(SAMPLE, { max: 6 });
  assert.ok(qs.length >= 3, 'got ' + qs.length);
  qs.forEach(q => {
    assert.ok(q.prompt.includes('_____'), q.prompt);
    assert.ok(q.source.toLowerCase().includes(q.answer.toLowerCase()), 'answer in source: ' + q.answer);
    assert.equal(new Set(q.options).size, 4, 'distinct options');
    assert.ok(q.options.includes(q.answer));
  });
  assert.equal(new Set(qs.map(q => q.answer)).size, qs.length, 'no repeated answers');
});

test('same passage gives the same question set', () => {
  const a = JSON.stringify(R.makeQuestions(SAMPLE, { max: 5 }));
  const b = JSON.stringify(R.makeQuestions(SAMPLE, { max: 5 }));
  assert.equal(a, b);
});

test('wrong answers pull the card back to ten minutes', () => {
  const card = { ease: 2.5, reps: 4, interval: 12 };
  const now = 1000000;
  const r = R.review(card, 1, now);
  assert.equal(r.reps, 0);
  assert.equal(r.interval, 0);
  assert.equal(r.dueAt, now + 10 * 60 * 1000);
  assert.ok(r.ease < 2.5);
});

test('intervals grow 1 → 3 → ease-scaled and ease never drops below 1.3', () => {
  let c = R.review({}, 4, 0);
  assert.equal(c.interval, 1);
  c = R.review(Object.assign({}, c, { lastSeenAt: 0 }), 4, 0);
  assert.equal(c.interval, 3);
  c = R.review(Object.assign({}, c, { lastSeenAt: 0 }), 5, 0);
  assert.ok(c.interval >= 7, 'third interval ' + c.interval);
  let low = { ease: 1.3, reps: 3, interval: 5 };
  low = R.review(low, 3, 0);
  assert.equal(low.ease, 1.3);
});

test('retention decays with time', () => {
  const card = { interval: 3, ease: 2.5, reps: 2, lastSeenAt: 0 };
  const day = 24 * 60 * 60 * 1000;
  const r0 = R.retention(card, 0);
  const r5 = R.retention(card, 5 * day);
  const r30 = R.retention(card, 30 * day);
  assert.ok(r0 > r5 && r5 > r30, `${r0} ${r5} ${r30}`);
  assert.equal(R.retention({}, 0), null);
});

test('due cards exclude future reviews', () => {
  const now = 1000;
  const cards = [{ dueAt: 500 }, { dueAt: 5000 }, { }];
  assert.equal(R.dueCards(cards, now).length, 2);
});

test('stats summarise the deck', () => {
  const now = 1000;
  const cards = [{ reps: 1, dueAt: 500 }, { reps: 0 }, { reps: 2, dueAt: 9000, interval: 3, ease: 2.5, lastSeenAt: 0 }];
  const s = R.stats(cards, now);
  assert.equal(s.total, 3);
  assert.equal(s.learned, 2);
  assert.equal(s.due, 2);
  assert.ok(s.retention !== null && s.retention <= 100);
});

test('typo inside a quarter of the answer counts as near', () => {
  assert.equal(R.checkAnswer({ answer: '엽록체' }, '엽록체').correct, true);
  const near = R.checkAnswer({ answer: '엽록체' }, '엽록쳬');
  assert.equal(near.correct, false);
  assert.equal(near.near, true);
  assert.equal(R.checkAnswer({ answer: '광합성' }, '호흡').near, false);
});

console.log('\n' + n + ' tests passed');
