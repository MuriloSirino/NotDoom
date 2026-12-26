import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
const read = (file) => readFileSync(root + file, 'utf8');
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).trim().split('\n');

test('ficha do Playloop', () => {
  const info = JSON.parse(read('playloop.json'));
  assert.deepEqual(info, { name: 'Setor Zero', tagline: 'Ache as chaves. Fuja vivo.', color: '#E0431B', image: 'capa.png' });
  assert(info.name.length <= 20 && info.tagline.length <= 32);
  const png = readFileSync(root + info.image);
  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  assert.equal(png.readUInt32BE(16), png.readUInt32BE(20), 'capa quadrada');
});

test('SDK carregado antes do jogo, com versão de mentira para testes', () => {
  const html = read('index.html');
  const sdk = html.indexOf('<script src="playloop.js"></script>');
  const game = html.indexOf('<script type="module" src="js/main.js"></script>');
  assert(sdk > 0 && game > sdk);
  assert(files.includes('playloop.js'));
});

test('tamanho e quantidade de arquivos', () => {
  const total = files.reduce((sum, f) => sum + statSync(root + f).size, 0);
  assert(files.length < 100, `${files.length} arquivos`);
  assert(total < 4_000_000, `${total} bytes`);
});

// O Playloop lê o repositório inteiro, inclusive testes e documentos.
// Por isso os nomes proibidos são montados aqui em pedaços, e nunca escritos por extenso.
test('nenhum arquivo cita armazenamento bloqueado', () => {
  const banned = new RegExp([...['local', 'session'].map((w) => `${w}Storage`), 'indexed' + 'DB', 'document' + '\\.cookie'].join('|'), 'i');
  for (const file of files.filter((f) => !f.endsWith('.png'))) assert.doesNotMatch(read(file), banned, file);
});

test('só tipos de arquivo aceitos, com nomes sem acento', () => {
  const accepted = /\.(html|js|mjs|css|json|txt|svg|png|jpg|gif|webp|mp3|ogg|wav|m4a|woff2?|ttf|otf)$/;
  for (const file of files) {
    assert.match(file, /^[\w./-]+$/, file);
    if (!file.endsWith('.md') && file !== '.gitignore') assert.match(file, accepted, file);
  }
  assert(statSync(root + 'capa.png').size <= 1_000_000, 'capa até 1 MB');
});

test('o que é baixado ao abrir cabe em internet lenta', () => {
  const total = files.filter((f) => /^(js|vendor)\/|^(index\.html|style\.css)$/.test(f)).reduce((sum, f) => sum + statSync(root + f).size, 0);
  assert(total < 200_000, `${total} bytes`);
});

test('todo módulo do jogo é pedido de uma vez no index.html', () => {
  const html = read('index.html');
  for (const file of files.filter((f) => f.startsWith('js/'))) assert(html.includes(`"${file}"`), file);
});

test('nada proibido pelo Playloop', () => {
  for (const file of files.filter((f) => /^(js\/|index\.html|style\.css)/.test(f))) {
    assert.doesNotMatch(read(file), /https?:\/\/|\b(alert|confirm|prompt)\(|window\.open|<form/, file);
  }
  for (const file of files.filter((f) => f.startsWith('js/sim/'))) {
    assert.doesNotMatch(read(file), /render\/|document\.|window\.|Playloop|Math\.random/, file);
  }
});
