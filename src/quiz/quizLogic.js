// Pure quiz rules: which question to ask next and how the score adds up.
// `quiz` is questions.json (options[0] is the right answer), `answers` is
// chrome.storage.local.quiz:
//   { "<painting>/<question id>": { ok, at, right, wrong } }

const DAY = 24 * 60 * 60 * 1000;
export const REPEAT_RIGHT = 30 * DAY;
export const REPEAT_WRONG = 2 * DAY;

export const answerKey = (art, id) => `${art}/${id}`;

// The caption (title, artist, year) would give away the "who painted this?"
// answer, so it stays hidden until that question was answered.
export const isRevealed = (answers, art) => answerKey(art, 'artist') in answers;

function isDue(answer, now) {
  if (!answer) return true;
  return now - answer.at >= (answer.ok ? REPEAT_RIGHT : REPEAT_WRONG);
}

// Next question for a painting: new ones in file order, then due repeats
// (oldest first). Nothing due here → null, unless nothing is due anywhere:
// then the round starts again with the oldest answer.
export function nextQuestion(quiz, answers, art, now = Date.now()) {
  const questions = quiz[art]?.questions;
  if (!questions) return null;
  const last = (q) => answers[answerKey(art, q.id)]?.at ?? 0;
  const byAge = [...questions].sort((a, b) => last(a) - last(b));
  const due = byAge.find((q) => isDue(answers[answerKey(art, q.id)], now));
  if (due) return due;

  const anyDue = Object.entries(quiz).some(([name, { questions: list }]) =>
    list.some((q) => isDue(answers[answerKey(name, q.id)], now))
  );
  return anyDue ? null : byAge[0];
}

export function withAnswer(answers, art, id, ok, now = Date.now()) {
  const key = answerKey(art, id);
  const { right = 0, wrong = 0 } = answers[key] ?? {};
  return {
    ...answers,
    [key]: { ok, at: now, right: right + (ok ? 1 : 0), wrong: wrong + (ok ? 0 : 1) },
  };
}

export function score(quiz, answers) {
  let right = 0;
  let wrong = 0;
  const paintings = Object.entries(quiz).map(([art, { title, questions }]) => {
    const mine = questions.map((q) => answers[answerKey(art, q.id)]).filter(Boolean);
    mine.forEach((a) => {
      right += a.right;
      wrong += a.wrong;
    });
    return {
      art,
      title,
      revealed: isRevealed(answers, art),
      solved: mine.filter((a) => a.ok).length,
      total: questions.length,
    };
  });
  return { right, wrong, paintings };
}
