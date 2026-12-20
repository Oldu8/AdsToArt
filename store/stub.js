// Shared by store/site.html and store/card.html (classic script, runs in <head>).
//   ?art=1        load the real content bundle with a fake chrome API (ads → art)
//   ?set=set_cats image set
//   ?seed=7       deterministic image choice (Math.random is seeded), so a shot is reproducible
(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('art') !== '1') return;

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

  // A still capture can land mid fade-in (art at ~20% opacity): show frames at full opacity at once.
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = attach.call(this, init);
    const style = document.createElement('style');
    style.textContent = '*{transition:none!important;animation:none!important}';
    root.appendChild(style);
    return root;
  };

  window.chrome = {
    runtime: { getURL: (p) => `/${p}` },
    storage: {
      sync: {
        get: async () => ({ enabled: true, selectedSet: params.get('set') || 'set_painting' }),
        set: async () => {},
      },
      local: { get: async () => ({ whitelist: [] }), set: async () => {} },
      onChanged: { addListener: () => {} },
    },
  };
  document.write('<script src="/build/content.bundle.js"><\/script>');
})();
