// npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  REPEAT_RIGHT,
  REPEAT_WRONG,
  nextQuestion,
  score,
  withAnswer,
} from '../src/quiz/quizLogic.js';

const read = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const quiz = {
  a: { title: 'A', questions: [{ id: '1' }, { id: '2' }] },
  b: { title: 'B', questions: [{ id: '1' }] },
};
const T = 1e12;

test('asks new questions in order and does not repeat them', () => {
  assert.equal(nextQuestion(quiz, {}, 'a', T).id, '1');
  let answers = withAnswer({}, 'a', '1', true, T);
  assert.equal(nextQuestion(quiz, answers, 'a', T).id, '2');
  answers = withAnswer(answers, 'a', '2', false, T);
  assert.equal(nextQuestion(quiz, answers, 'a', T), null);
});

test('a wrong answer returns after two days, a right one after thirty', () => {
  let answers = withAnswer({}, 'a', '1', true, T);
  answers = withAnswer(answers, 'a', '2', false, T);
  assert.equal(nextQuestion(quiz, answers, 'a', T + REPEAT_WRONG).id, '2');
  answers = withAnswer(answers, 'a', '2', true, T + REPEAT_WRONG);
  assert.equal(nextQuestion(quiz, answers, 'a', T + REPEAT_RIGHT - 1), null);
  assert.equal(nextQuestion(quiz, answers, 'a', T + REPEAT_RIGHT).id, '1');
});

test('starts again with the oldest answer when every painting is done', () => {
  let answers = withAnswer({}, 'a', '2', true, T);
  answers = withAnswer(answers, 'a', '1', true, T + 1);
  answers = withAnswer(answers, 'b', '1', true, T + 2);
  assert.equal(nextQuestion(quiz, answers, 'a', T + 3).id, '2');
});

test('unknown painting has no quiz', () => {
  assert.equal(nextQuestion(quiz, {}, 'nope', T), null);
});

test('score counts every attempt and solved questions', () => {
  let answers = withAnswer({}, 'a', '1', false, T);
  answers = withAnswer(answers, 'a', '1', true, T + 1);
  const s = score(quiz, answers);
  assert.deepEqual([s.right, s.wrong], [1, 1]);
  assert.deepEqual(s.paintings[0], { art: 'a', title: 'A', revealed: false, solved: 1, total: 2 });
  answers = withAnswer(answers, 'b', 'artist', false, T);
  assert.equal(score(quiz, answers).paintings[1].revealed, true);
});

test('questions.json: four different options, pictures exist in the catalog', () => {
  const questions = read('../src/quiz/questions.json');
  const arts = new Set(
    Object.values(read('../images/catalog.json')).flatMap((s) => s.images.map((i) => i.art))
  );
  for (const [art, { questions: list, ...info }] of Object.entries(questions)) {
    assert.ok(arts.has(art), art);
    assert.ok(info.title && info.artist && info.year && info.fact, art);
    assert.ok(list.some((q) => q.id === 'artist'), art);
    assert.equal(new Set(list.map((q) => q.id)).size, list.length, art);
    list.forEach((q) => assert.equal(new Set(q.options).size, 4, `${art}/${q.id}`));
  }
});
