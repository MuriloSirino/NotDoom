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

test('SDK carregado antes do jogo e fora do repositório', () => {
  const html = read('index.html');
  const sdk = html.indexOf('<script src="playloop.js"></script>');
  const game = html.indexOf('<script type="module" src="js/main.js"></script>');
  assert(sdk > 0 && game > sdk);
  assert(!files.includes('playloop.js'));
});

test('tamanho e quantidade de arquivos', () => {
  const total = files.reduce((sum, f) => sum + statSync(root + f).size, 0);
  assert(files.length < 100, `${files.length} arquivos`);
  assert(total < 4_000_000, `${total} bytes`);
});

test('nada proibido pelo Playloop', () => {
  for (const file of files.filter((f) => /^(js\/|index\.html|style\.css)/.test(f))) {
    assert.doesNotMatch(read(file), /localStorage|sessionStorage|indexedDB|document\.cookie|https?:\/\//, file);
  }
  for (const file of files.filter((f) => f.startsWith('js/sim/'))) {
    assert.doesNotMatch(read(file), /three\.min|document\.|window\.|Playloop|Math\.random/, file);
  }
});
