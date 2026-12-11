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

  var PARTICLES = ['이라는', '이라고', '이라', '이란', '에서는', '으로는', '으로서', '에게서', '와의', '과의', '입니다', '합니다', '에서', '에게', '으로', '로서', '보다', '까지', '부터', '처럼', '이며', '하고', '지만', '에는', '에도', '이나', '거나', '라고', '라는', '이다', '한다', '된다', '였다', '이고', '해서'];
  // Endings that only ever sit on a noun. A word counts as a noun candidate only if the passage
  // shows it at least once wearing one of these (or bare as a number like 1592년).
  var NOMINAL = ['이라는', '이라고', '이라', '이란', '에서는', '으로는', '으로서', '에게서', '와의', '과의', '입니다', '에서', '에게', '으로', '로서', '보다', '까지', '부터', '처럼', '이며', '에는', '에도', '이나', '라는', '이다', '이고',
    '이', '가', '은', '을', '를', '의', '에', '로', '와', '과', '도', '만'];
  var EN_DET = ['the', 'a', 'an', 'of', 'in', 'on', 'by', 'through', 'with', 'from', 'for', 'into', 'this', 'these', 'its', 'their', 'our', 'his', 'her'];
  var EN_STOP = ('the a an of to in on at by for with from and or but is are was were be been being as that this these those it its into than then so such which who whom what when where while also not no can may will would should could has have had do does did there their they them through about over under between during').split(' ');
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

  /** Same as stem(), plus whether what was peeled off is a noun-only ending. */
  function stemInfo(word) {
    var w = stem(word);
    var tail = word.slice(w.length);
    return { stem: w, nominal: tail !== '' && NOMINAL.indexOf(tail) >= 0 };
  }

  function kindOf(w) {
    if (/^[0-9]+[가-힣a-z%]{0,2}$/.test(w)) return 'num';
    if (/^[a-z]+$/.test(w)) return 'latin';
    return 'hangul';
  }

  function tokenize(sentence) {
    return String(sentence)
      .toLowerCase()
      .replace(/[^0-9a-z가-힣\s]/g, ' ')
      .split(/\s+/)
      .map(stem)
      .filter(function (w) { return w.length >= 2 && STOP.indexOf(w) === -1 && EN_STOP.indexOf(w) === -1; });
  }

  /** Raw words of a sentence, lower-cased, before stemming. */
  function rawWords(sentence) {
    return String(sentence).toLowerCase().replace(/[^0-9a-z가-힣\s]/g, ' ').split(/\s+/).filter(Boolean);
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
    var count = {}, nounSeen = {};
    sentences.forEach(function (s) {
      tokenize(s).forEach(function (w) { count[w] = (count[w] || 0) + 1; });
      var words = rawWords(s);
      words.forEach(function (raw, i) {
        var info = stemInfo(raw);
        if (info.nominal) nounSeen[info.stem] = true;
        // English has no particles; a word right after a determiner or preposition is a noun.
        if (/^[a-z]+$/.test(raw) && i > 0 && EN_DET.indexOf(words[i - 1]) >= 0) nounSeen[raw] = true;
      });
    });
    return Object.keys(count)
      .filter(function (w) {
        var k = kindOf(w);
        if (k === 'num') return /[0-9]/.test(w) && w.length >= 2;
        if (k === 'latin') return w.length >= 4 && !/(ed|ing|ly)$/.test(w) && (nounSeen[w] || count[w] >= 2);
        // Korean: must have appeared with a noun-only ending somewhere in the passage,
        // so verb forms like 이끌고, 일정한, 활발하 never become answers.
        return w.length >= 2 && nounSeen[w] && !/(다|요|는|던|면|며|하|고|서|게|지|여|아|어)$/.test(w);
      })
      .sort(function (a, b) { return count[b] - count[a] || b.length - a.length || a.localeCompare(b); })
      .map(function (w) { return { term: w, count: count[w], kind: kindOf(w) }; });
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
      if (!before || !/[0-9a-z가-힣-]/.test(before)) { at = i; break; }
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

  /**
   * Three wrong options for one question. Same kind as the answer first (a year for a year,
   * a noun for a noun), close in length, and taken from sentences near the source sentence so
   * they belong to the same part of the topic. A per-answer rotation stops every question in a
   * deck from showing the same three words.
   */
  function pick(cands, answer, near) {
    var a = String(answer).toLowerCase();
    var kind = kindOf(a);
    var nearSet = near || {};
    var pool = cands.filter(function (c) { return c.term.toLowerCase() !== a; })
      .map(function (c) {
        var score = 0;
        if (c.kind === kind) score += 4;
        var gap = Math.abs(c.term.length - a.length);
        if (gap <= 2) score += 2; else if (gap > 3) score -= 3;   // length should not give it away
        if (nearSet[c.term]) score += 2;
        score += Math.min(c.count, 3) * 0.5;
        return { term: c.term, score: score };
      })
      .sort(function (x, y) { return y.score - x.score || x.term.localeCompare(y.term); });
    function rotate(list) {
      return list.slice(0, 5).map(function (c) { return c.term; })
        .sort(function (x, y) { return hash(x + a) - hash(y + a); });
    }
    var same = rotate(pool.filter(function (c) { return kindOf(c.term) === kind; }));
    var other = rotate(pool.filter(function (c) { return kindOf(c.term) !== kind; }));
    var out = same.concat(other).slice(0, 3);
    if (kind === 'num' && out.length < 3) {
      var m = a.match(/^([0-9]+)(.*)$/);
      [5, -5, 10, -10, 1, -1, 3, -3].forEach(function (d) {
        var v = (parseInt(m[1], 10) + d) + m[2];
        if (out.length < 3 && v !== a && out.indexOf(v) < 0 && parseInt(m[1], 10) + d > 0) out.push(v);
      });
    }
    return out;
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
    var candObjs = candidateTerms(sentences);
    var cands = candObjs.map(function (c) { return c.term; });
    var sentTerms = sentences.map(tokenize);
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
      var near = {};
      [sent.index - 2, sent.index - 1, sent.index + 1, sent.index + 2].forEach(function (k) {
        (sentTerms[k] || []).forEach(function (t) { near[t] = true; });
      });
      var options = pick(candObjs, built.term, near);
      if (options.length < 2) continue;              // not enough to make a fair choice
      if (built.answer.toLowerCase() === built.term && built.answer !== built.term) {
        options = options.map(function (o) { return o.charAt(0).toUpperCase() + o.slice(1); });
      }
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
    ease = Math.min(2.6, Math.max(1.3, ease + (quality === 5 ? 0.1 : quality === 4 ? 0.02 : -0.08)));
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

  function checkAnswer(card, given, mode) {
    var a = normalizeAnswer(given);
    var target = normalizeAnswer(card.answer);
    if (!a) return { correct: false, near: false };
    if (a === target) return { correct: true, near: false };
    if (mode === 'choice') return { correct: false, near: false };   // a wrong button is a wrong answer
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
    editDistance: editDistance,
    stemInfo: stemInfo
  };
});
