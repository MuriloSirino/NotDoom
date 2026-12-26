// Playloop de mentira, só para testar fora do app: o Playloop usa sempre o arquivo verdadeiro.
// O save fica na memória e some ao fechar a página. window.__playloop serve aos testes.
(function (root) {
  root.createFakePlayloop = function ({ saved = null, loadFailures = 0, saveFailures = 0 } = {}) {
    const listeners = { pause: [], resume: [], mute: [] };
    const clone = (v) => (v === null ? null : JSON.parse(JSON.stringify(v)));
    const fake = {
      calls: [],
      saved,
      loadFailures,
      saveFailures,
      emit(name, value) { listeners[name].forEach((fn) => fn(value)); },
      count(name) { return fake.calls.filter((c) => c[0] === name).length; },
      sdk: {
        ready() { fake.calls.push(['ready']); },
        start() { fake.calls.push(['start']); },
        score(n) { fake.calls.push(['score', n]); },
        complete() { fake.calls.push(['complete']); },
        async load() {
          fake.calls.push(['load']);
          if (fake.loadFailures-- > 0) throw new Error('load falhou');
          return clone(fake.saved);
        },
        async save(data) {
          fake.calls.push(['save', clone(data)]);
          if (fake.saveFailures-- > 0) throw new Error('save falhou');
          fake.saved = clone(data);
          fake.onSaved?.(fake.saved);
        },
        onPause(fn) { listeners.pause.push(fn); },
        onResume(fn) { listeners.resume.push(fn); },
        onMuteChange(fn) { listeners.mute.push(fn); },
      },
    };
    return fake;
  };
  if (root.document) {
    root.__playloop = root.createFakePlayloop(root.__fakeOptions || {});
    root.Playloop = root.__playloop.sdk;
  }
})(globalThis);
