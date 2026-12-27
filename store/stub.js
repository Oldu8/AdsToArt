// Shared by store/site.html and store/card.html (classic script, runs in <head>).
//   ?art=1        load the real content bundle with a fake chrome API (ads → art)
//   ?art=live     … with the chrome API of the parent page (store/demo.html), shared with the popup
//   ?set=set_cats image set
//   ?quiz=1       show the quiz button on pictures
//   ?quiz=ask     … and open the question
//   ?quiz=ask&answer=Edvard%20Munch  … and pick that answer
//   ?seed=7       deterministic image choice (Math.random is seeded), so a shot is reproducible
(() => {
  const params = new URLSearchParams(location.search);
  const live = params.get('art') === 'live';
  if (params.get('art') !== '1' && !live) return;

  if (params.get('seed')) {
    let a = Number(params.get('seed')) >>> 0;
    // mulberry32
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  if (live) {
    window.chrome = parent.demoChrome;
    document.write('<script src="/build/content.bundle.js"><\/script>');
    return;
  }

  // A still capture can land mid fade-in (art at ~20% opacity): show frames at full opacity at once.
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = attach.call(this, init);
    const style = document.createElement('style');
    style.textContent = '*{transition:none!important;animation:none!important}';
    root.appendChild(style);
    if (params.get('quiz') === 'ask') playQuiz(root);
    return root;
  };

  // The shadow root is closed, so clicks on the quiz are made from here.
  function playQuiz(root) {
    const when = (find, act) => {
      const timer = setInterval(() => {
        const node = find();
        if (!node) return;
        clearInterval(timer);
        // the panel ignores clicks in its first 400 ms
        setTimeout(() => act(node), 600);
      }, 50);
    };
    const answer = params.get('answer');
    when(() => root.querySelector('.quiz-open'), (open) => {
      open.click();
      when(() => root.querySelector('.answers'), (list) => {
        if (answer) [...list.children].find((b) => b.textContent === answer).click();
        else root.activeElement?.blur();
      });
    });
  }

  const area = (store) => ({
    get: async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])),
    set: async (values) => { Object.assign(store, values); },
  });
  window.chrome = {
    runtime: { getURL: (p) => `/${p}` },
    storage: {
      sync: area({ enabled: true, selectedSet: params.get('set') || 'set_painting', quiz: params.has('quiz') }),
      local: area({ whitelist: [] }),
      onChanged: { addListener: () => {} },
    },
  };
  document.write('<script src="/build/content.bundle.js"><\/script>');
})();
