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

const HISTORY = '임진왜란은 1592년 일본이 조선을 침략하면서 시작되었다. 전쟁 초기에 조선군은 한양을 빼앗기고 북쪽으로 후퇴하였다. 이순신은 수군을 이끌고 한산도 대첩에서 일본 수군을 크게 물리쳤다. 수군의 승리로 일본군은 바다를 통한 보급에 어려움을 겪었다. 각 지역에서는 의병이 일어나 일본군과 싸웠다. 명나라의 지원군이 도착하면서 전세가 바뀌었다. 1597년 일본은 다시 침략하였는데 이를 정유재란이라 한다. 전쟁은 1598년 도요토미 히데요시가 죽으면서 끝났다.';
const ECON = '수요는 소비자가 일정한 가격에 사려고 하는 상품의 양이다. 가격이 오르면 수요량은 줄어들고 가격이 내리면 수요량은 늘어난다. 이것을 수요의 법칙이라고 한다. 공급은 생산자가 일정한 가격에 팔려고 하는 상품의 양이다. 가격이 오르면 공급량은 늘어난다.';

test('verbs and adjectives never become answers or options', () => {
  const bad = /(고|서|면서|하|한|어|아|는데|이라)$/;
  [SAMPLE, HISTORY, ECON].forEach(t => {
    R.makeQuestions(t, { max: 8 }).forEach(q => {
      assert.ok(!bad.test(q.answer), 'answer ' + q.answer);
      q.options.forEach(o => assert.ok(!['이끌고', '빼앗기고', '일정한', '활발하', '줄어들고', '침략하였는데'].includes(o), 'option ' + o));
    });
  });
});

test('a year is answered among years, and decks do not reuse one option set', () => {
  const qs = R.makeQuestions(HISTORY, { max: 8 });
  const yq = qs.find(q => /^[0-9]{4}년$/.test(q.answer));
  assert.ok(yq, 'some question asks for a year');
  assert.ok(yq.options.filter(o => /^[0-9]{4}년$/.test(o)).length >= 3, yq.options.join(','));
  const sets = new Set(qs.map(q => q.options.filter(o => o !== q.answer).sort().join('|')));
  assert.ok(sets.size >= Math.ceil(qs.length / 2), 'distinct distractor sets: ' + sets.size);
});

test('English text: no function words, no case-only duplicate options', () => {
  const qs = R.makeQuestions('Photosynthesis is the process by which plants use light energy to make glucose. Chlorophyll in the chloroplasts absorbs light. Plants take in carbon dioxide through the stomata. Oxygen is released as a by-product of photosynthesis.', { max: 8 });
  assert.ok(qs.length >= 2);
  qs.forEach(q => {
    assert.ok(!['the', 'is', 'released', 'by'].includes(q.answer.toLowerCase()), q.answer);
    const low = q.options.map(o => o.toLowerCase());
    assert.equal(new Set(low).size, low.length, q.options.join(','));
  });
});

test('clicking a wrong option is a miss, even if it is one letter off', () => {
  const r = R.checkAnswer({ answer: '1597년' }, '1598년', 'choice');
  assert.equal(r.correct, false);
  assert.equal(r.near, false);
  assert.equal(R.review({ ease: 2.5, reps: 2, interval: 3 }, 1, 0).interval, 0);
});

test('ease stays inside 1.3–2.6 however many easy answers', () => {
  let c = { ease: 2.5, reps: 0, interval: 0 };
  for (let i = 0; i < 12; i++) c = Object.assign(c, R.review(c, 5, 0));
  assert.ok(c.ease <= 2.6, 'ease ' + c.ease);
});

console.log('\n' + n + ' tests passed');
