/* 되새김 (Recap) — turns a study passage into questions you can actually review.
 *
 * Pipeline: split into sentences → score every sentence (TF-IDF + position + cue words)
 *          → pick key terms inside the best sentences → build cloze questions with
 *            near-miss distractors → schedule each question with a forgetting curve.
 *
 * Pure functions, no dependencies; shared by the page and the tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Recap = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STOP = ('그리고 그러나 하지만 그래서 왜냐하면 예를 들어 결국 따라서 즉 또한 이 그 저 것 수 등 및 를 을 이 가 은 는 에 의 로 와 과 도 만 보다 위해 통해 있는 있다 없다 한다 하였다 된다 되었다 이다 아니다 매우 정말 가장 더 덜 잘 못 안 못한 같은 다른 모든 어떤 무슨 우리 그들 저희 당신 너희').split(' ');

  function normalize(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function splitSentences(text) {
    var t = String(text || '').replace(/\r/g, '');
    var parts = t.split(/(?<=[.!?。？！])\s+|\n+/);
    var out = [];
    parts.forEach(function (p) {
      var s = normalize(p);
      if (s.length >= 8) out.push(s);
    });
    return out;
  }

  var PARTICLES = ['입니다', '합니다', '에서', '에게', '으로', '보다', '까지', '부터', '처럼', '이며', '하고', '지만', '에는', '에도', '이나', '거나', '라고', '라는', '이다', '한다', '된다', '였다', '이며', '이고', '해서'];
  // Single-syllable particles are peeled off only when a real noun remains; verb endings are
  // filtered out later instead, because stripping 는 from 만드는 would leave a non-word.
  var ONE = ['이', '가', '은', '을', '를', '의', '에', '로', '와', '과', '도', '만'];

  /** Korean particles ride on the noun, so peel them off before ranking or blanking. */
  function stem(word) {
    var w = word;
    for (var i = 0; i < PARTICLES.length; i++) {
      var p = PARTICLES[i];
      if (w.length - p.length >= 2 && w.slice(-p.length) === p) { w = w.slice(0, -p.length); break; }
    }
    for (var j = 0; j < ONE.length; j++) {
      var q = ONE[j];
      if (w.length - q.length >= 2 && w.slice(-q.length) === q) { w = w.slice(0, -q.length); break; }
    }
    return w;
  }

  function tokenize(sentence) {
    return String(sentence)
      .toLowerCase()
      .replace(/[^0-9a-z가-힣\s]/g, ' ')
      .split(/\s+/)
      .map(stem)
      .filter(function (w) { return w.length >= 2 && STOP.indexOf(w) === -1; });
  }

  /** Document frequency over the passage, then per-sentence TF-IDF sum. */
  function sentenceScores(sentences) {
    var df = {};
    var toks = sentences.map(tokenize);
    toks.forEach(function (list) {
      var seen = {};
      list.forEach(function (w) { if (!seen[w]) { seen[w] = 1; df[w] = (df[w] || 0) + 1; } });
    });
    var N = sentences.length || 1;
    return toks.map(function (list, i) {
      var tf = {};
      list.forEach(function (w) { tf[w] = (tf[w] || 0) + 1; });
      var score = 0;
      Object.keys(tf).forEach(function (w) {
        var idf = Math.log((N + 1) / ((df[w] || 1) + 0.5));
        score += (1 + Math.log(tf[w])) * idf;
      });
      var len = list.length || 1;
      score = score / Math.sqrt(len);                       // long sentences should not win by size
      if (i === 0) score *= 1.25;                            // openings usually carry the claim
      if (/[0-9]/.test(sentences[i])) score *= 1.12;         // numbers are easy to test
      if (/(정의|원인|결과|때문|의미|핵심|중요|반드시)/.test(sentences[i])) score *= 1.1;
      return { index: i, text: sentences[i], score: Math.round(score * 100) / 100, terms: list };
    }).sort(function (a, b) { return b.score - a.score || a.index - b.index; });
  }

  /** Candidate answer terms: not stopwords, not too short, prefer words used more than once. */
  function candidateTerms(sentences) {
    var count = {};
    sentences.forEach(function (s) {
      tokenize(s).forEach(function (w) { count[w] = (count[w] || 0) + 1; });
    });
    return Object.keys(count)
      .filter(function (w) { return w.length >= 3 && !/(다|요|는|던|면|며)$/.test(w); })
      .sort(function (a, b) { return count[b] - count[a] || b.length - a.length || a.localeCompare(b); })
      .map(function (w) { return { term: w, count: count[w] }; });
  }

  /** Replace the first occurrence of `term` with a blank, leaving any particle attached to it.
   *  Korean writes 광합성은 as one word, so a whole-word match would miss the noun we ranked. */
  function blankOut(sentence, term) {
    var hay = String(sentence).toLowerCase();
    var needle = String(term).toLowerCase();
    if (!needle) return null;
    var at = -1;
    for (var i = 0; i + needle.length <= hay.length; i++) {
      if (hay.substr(i, needle.length) !== needle) continue;
      var before = i === 0 ? '' : hay[i - 1];
      if (!before || !/[0-9a-z가-힣]/.test(before)) { at = i; break; }
    }
    if (at < 0) return null;
    var answer = String(sentence).substr(at, needle.length);
    return {
      prompt: String(sentence).slice(0, at) + '_____' + String(sentence).slice(at + needle.length),
      answer: answer
    };
  }

  function editDistance(a, b) {
    a = a || ''; b = b || '';
    var m = a.length, n = b.length;
    var prev = new Array(n + 1);
    for (var j = 0; j <= n; j++) prev[j] = j;
    for (var i = 1; i <= m; i++) {
      var cur = [i];
      for (var k = 1; k <= n; k++) {
        cur[k] = Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  function pick(distractors, exclude, answer) {
    var pool = distractors.filter(function (d) {
      return d !== exclude && d !== answer && Math.abs(d.length - answer.length) <= 3;
    });
    return pool.slice(0, 3);
  }

  /**
   * Build cloze questions from a passage.
   * @param {string} text
   * @param {object} opts {max: number, perSentence: 1}
   */
  function makeQuestions(text, opts) {
    var o = opts || {};
    var max = o.max || 8;
    var sentences = splitSentences(text);
    if (!sentences.length) return [];
    var ranked = sentenceScores(sentences);
    var cands = candidateTerms(sentences).map(function (c) { return c.term; });
    var used = {};
    var questions = [];
    for (var i = 0; i < ranked.length && questions.length < max; i++) {
      var sent = ranked[i];
      var terms = sent.terms.filter(function (t) { return cands.indexOf(t) >= 0; })
        .sort(function (a, b) {
          var ca = cands.indexOf(a), cb = cands.indexOf(b);
          return ca - cb || b.length - a.length;
        });
      var built = null;
      for (var j = 0; j < terms.length; j++) {
        if (used[terms[j]]) continue;
        var b = blankOut(sent.text, terms[j]);
        if (!b) continue;
        built = { prompt: b.prompt, answer: b.answer, term: terms[j] };
        break;
      }
      if (!built) continue;
      used[built.term] = true;
      var options = pick(cands, built.answer, built.answer);
      var shuffled = options.concat([built.answer]);
      // Deterministic shuffle so a passage always yields the same question set.
      shuffled.sort(function (a, b) { return hash(a + built.answer) - hash(b + built.answer); });
      questions.push({
        id: 'q' + sent.index,
        source: sent.text,
        prompt: built.prompt,
        answer: built.answer,
        options: shuffled,
        score: sent.score,
        explanation: '근거 문장: ' + sent.text
      });
    }
    return questions;
  }

  function hash(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
    return h;
  }

  // --- scheduling -----------------------------------------------------------

  var DAY = 24 * 60 * 60 * 1000;

  /** SM-2 flavoured: ease moves with the answer, interval grows with it. */
  function review(card, quality, nowMs) {
    var now = nowMs === undefined ? Date.now() : nowMs;
    var ease = card.ease === undefined ? 2.5 : card.ease;
    var reps = card.reps || 0;
    var interval = card.interval || 0;

    if (quality < 3) {
      reps = 0; interval = 0; ease = Math.max(1.3, ease - 0.2);
      return { ease: round2(ease), reps: reps, interval: interval, dueAt: now + 10 * 60 * 1000, lastQuality: quality };
    }
    ease = Math.max(1.3, ease + (quality === 5 ? 0.1 : quality === 4 ? 0.02 : -0.08));
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 3;
    else interval = Math.round(Math.max(1, interval) * ease);
    return { ease: round2(ease), reps: reps, interval: interval, dueAt: now + interval * DAY, lastQuality: quality };
  }

  function round2(v) { return Math.round(v * 100) / 100; }

  /** R = exp(-t / S), S grows with repetitions and ease. */
  function retention(card, nowMs) {
    if (card.lastSeenAt === undefined || card.lastSeenAt === null) return null;
    var now = nowMs === undefined ? Date.now() : nowMs;
    var stability = Math.max(0.5, (card.interval || 1) * (card.ease || 2.5) * 0.8);
    var days = Math.max(0, (now - card.lastSeenAt) / DAY);
    return Math.round(Math.exp(-days / stability) * 100);
  }

  function dueCards(cards, nowMs) {
    var now = nowMs === undefined ? Date.now() : nowMs;
    return cards.filter(function (c) { return !c.dueAt || c.dueAt <= now; });
  }

  function stats(cards, nowMs) {
    var now = nowMs === undefined ? Date.now() : nowMs;
    var seen = cards.filter(function (c) { return c.reps > 0; });
    var rets = seen.map(function (c) { return retention(c, now); }).filter(function (v) { return v !== null; });
    return {
      total: cards.length,
      due: dueCards(cards, now).length,
      learned: seen.length,
      retention: rets.length ? Math.round(rets.reduce(function (a, b) { return a + b; }, 0) / rets.length) : null
    };
  }

  // --- answer checking ------------------------------------------------------

  function normalizeAnswer(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function checkAnswer(card, given) {
    var a = normalizeAnswer(given);
    var target = normalizeAnswer(card.answer);
    if (!a) return { correct: false, near: false };
    if (a === target) return { correct: true, near: false };
    var dist = editDistance(a, target);
    var near = dist <= Math.max(1, Math.floor(target.length / 4));
    return { correct: false, near: near, distance: dist };
  }

  return {
    splitSentences: splitSentences,
    sentenceScores: sentenceScores,
    candidateTerms: candidateTerms,
    blankOut: blankOut,
    makeQuestions: makeQuestions,
    review: review,
    retention: retention,
    dueCards: dueCards,
    stats: stats,
    checkAnswer: checkAnswer,
    editDistance: editDistance
  };
});
