import quiz from '../quiz/questions.json';
import { isRevealed, nextQuestion, withAnswer } from '../quiz/quizLogic.js';

// Below this four answers don't fit legibly.
const MIN_WIDTH = 250;
const MIN_HEIGHT = 200;
// A double click on "?" must not pick the answer that appears under it.
const CLICK_GUARD_MS = 400;

export const QUIZ_CSS = `
  .quiz-open {
    all: initial;
    position: absolute;
    /* Left of the rating star. */
    right: 44px;
    bottom: 8px;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: #ffc93c;
    color: #2b2d31;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
    font: 700 16px/28px system-ui, sans-serif;
    text-align: center;
    cursor: pointer;
  }
  .quiz {
    position: absolute;
    /* Covers the rating star. */
    z-index: 2;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    box-sizing: border-box;
    padding: 12px;
    overflow: auto;
    background: linear-gradient(
      rgba(24, 25, 28, 0.15) calc(100% - 280px),
      rgba(24, 25, 28, 0.93) calc(100% - 150px)
    );
    color: #fff;
    font: 13px/1.35 system-ui, sans-serif;
    text-align: left;
  }
  .quiz p { margin: 0 0 8px; }
  .quiz .ask { font-size: 15px; font-weight: 650; text-shadow: 0 1px 3px #000; }
  .quiz .answers { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .quiz button {
    all: initial;
    box-sizing: border-box;
    padding: 8px 9px;
    border-radius: 7px;
    background: #f2f3f4;
    color: #2b2d31;
    font: 600 13px/1.25 system-ui, sans-serif;
    text-align: center;
    cursor: pointer;
  }
  .quiz button:hover { background: #ffc93c; }
  .quiz .verdict { color: #ffc93c; font-size: 15px; font-weight: 700; }
  .quiz .verdict.wrong { color: #ff9d6b; }
  .quiz .actions { display: flex; gap: 6px; }
  .quiz .actions button { flex: 1; }
  .quiz .actions .quiet { background: rgba(255, 255, 255, 0.2); color: #fff; }
  .quiz-open:focus-visible, .quiz button:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 2px;
  }
`;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className, text, onClick) {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function readAnswers() {
  return (await chrome.storage.local.get(['quiz'])).quiz ?? {};
}

async function isOn() {
  return (await chrome.storage.sync.get(['quiz'])).quiz !== false;
}

// The "?" button and question panel of one art frame.
// `setArt(art)` is called whenever the frame shows another picture.
export function createQuiz(shadow, { width, height }) {
  const fits = width >= MIN_WIDTH && height >= MIN_HEIGHT;
  let art = null;
  let nodes = [];

  function clear() {
    nodes.forEach((node) => node.remove());
    nodes = [];
  }

  function mount(node) {
    clear();
    nodes = [node];
    shadow.append(node);
  }

  // "Extension context invalidated": the extension was updated while this
  // page stayed open. The quiz just goes away.
  const guarded = (action) => () => action().catch(clear);

  async function showBadge() {
    const current = art;
    const [on, answers] = await Promise.all([isOn(), readAnswers()]);
    if (current !== art) return;
    clear();
    if (!on || !nextQuestion(quiz, answers, art)) return;
    const open = button('quiz-open', '?', guarded(ask));
    open.setAttribute('aria-label', 'Quiz about this picture');
    open.title = 'Quiz';
    mount(open);
  }

  async function ask() {
    const question = nextQuestion(quiz, await readAnswers(), art);
    if (!question) {
      clear();
      return;
    }
    const panel = element('div', 'quiz');
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Quiz');
    const answers = element('div', 'answers');
    const [correct] = question.options;
    const shownAt = performance.now();
    let answered = false;
    answers.append(
      ...shuffled(question.options).map((option) =>
        button('', option, guarded(async () => {
          if (answered || performance.now() - shownAt < CLICK_GUARD_MS) return;
          answered = true;
          await reply(question, option === correct);
        }))
      )
    );
    panel.append(element('p', 'ask', question.q), answers);
    mount(panel);
    answers.firstChild.focus({ preventScroll: true });
  }

  async function reply(question, ok) {
    // Read again: another tab may have saved an answer meanwhile.
    const answers = withAnswer(await readAnswers(), art, question.id, ok);
    await chrome.storage.local.set({ quiz: answers });

    const { title, artist, year, fact } = quiz[art];
    const [correct] = question.options;
    const panel = element('div', 'quiz');
    const verdict = element(
      'p',
      ok ? 'verdict' : 'verdict wrong',
      ok ? `Right! ${correct}` : `Not quite. It’s: ${correct}`
    );
    verdict.setAttribute('role', 'status');
    const actions = element('div', 'actions');
    if (nextQuestion(quiz, answers, art)) {
      actions.append(button('', 'Next question', guarded(ask)));
    }
    actions.append(button('quiet', 'Close', guarded(showBadge)));
    panel.append(
      verdict,
      ...(isRevealed(answers, art)
        ? [element('p', '', `${title}. ${artist}, ${year}`)]
        : []),
      element('p', '', fact),
      actions
    );
    mount(panel);
    actions.firstChild.focus({ preventScroll: true });
  }

  return {
    setArt(next) {
      art = fits && quiz[next] ? next : null;
      clear();
      if (art) guarded(showBadge)();
    },
  };
}
