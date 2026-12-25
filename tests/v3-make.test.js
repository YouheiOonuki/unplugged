'use strict';
// 紙を作る画面の形（yorozu-plans Q-2532・D2194）: 面（枚数と主のボタン 1 つ）→ 主な入力 → 見本 → 折りたたみの設定
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../calc.js'), P = require('../puzzle.js'), S = require('../sheets.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const urlOf = (f) => require('node:url').pathToFileURL(path.join(__dirname, '..', f)).href;

for (const [f, up] of [['index.html', './'], ['en/index.html', '../']]) test(f + ': 面 → 主な入力 → 見本 → 折りたたみの設定 → そのほかの順。主のボタンは 1 つで面の中。h1 と JSON-LD の name が同じ', () => {
  const html = read(f);
  const at = ['<main class="v3-make">', '<h1>', 'class="v3-out"', 'id="made"', 'class="btn-primary"', 'class="v3-set"', 'name="step"', 'name="level"', 'class="v3-sample"', 'id="sheets"', 'class="v3-fold"', 'id="opt-cards"', 'class="v3-rest"', '</main>', '<dialog'].map((s) => html.indexOf(s));
  assert.ok(at[0] > 0);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.equal(html.split('btn-primary').length - 1, 1);
  assert.equal(html.match(/<h1>([^<]+)<\/h1>/)[1], html.match(/"name": "([^"]+)"/)[1]);
  assert.ok(html.indexOf(`href="${up}skin-v3.css"`) > html.indexOf(`href="${up}style.css"`));
  assert.doesNotMatch(html, /app-header|app-main|app-footer/);
});
test('面の字: 枚数・ならうこと・マスの数・中身。問題の番号は入れない', () => {
  const f = (o) => { const s = C.normalizeSettings({ step: 1, level: 'easy', mode: 'yaji', seed: 12345, boards: 1, parts: { board: true, cards: true, answer: true }, ...o }); return C.face(s, S.buildPages(s).pages.length, P); };
  assert.deepEqual(f({}), { made: 'A4 3枚', by: 'じゅんばん 4×4／盤面・カード・こたえ', parts: '盤面・カード・こたえ' });
  assert.deepEqual(f({ step: 2, level: 'hard', parts: { board: false, cards: false, answer: true } }), { made: 'A4 1枚', by: 'くりかえし 6×6／こたえ', parts: 'こたえ' });
  assert.deepEqual(f({ parts: { board: false, cards: false, answer: false } }), { made: '印刷するものを選んでください。', by: '', parts: '' });
});
test('面の字（英語）: 枚数・用紙・ならうこと・マスの数・中身', () => {
  const f = (o, paper) => { const s = C.normalizeSettings({ step: 1, level: 'easy', mode: 'yaji', seed: 12345, boards: 1, parts: { board: true, cards: true, answer: true }, ...o }); return C.faceEn(s, S.buildPages(Object.assign({}, s, { lang: 'en', paper })).pages.length, P, S, paper); };
  assert.deepEqual(f({}, 'a4'), { made: '3 pages, A4', by: 'Sequence 4×4: board, cards, answers', parts: 'board, cards, answers' });
  assert.deepEqual(f({ step: 3, level: 'hard', mode: 'muki', parts: { board: false, cards: false, answer: true } }, 'letter'), { made: '1 page, US Letter', by: 'If 6×6: answers', parts: 'answers' });
  assert.deepEqual(f({ parts: { board: false, cards: false, answer: false } }, 'a4'), { made: 'Choose what to print.', by: '', parts: '' });
});

let hasPw = true;
try { require.resolve('playwright'); } catch (e) { hasPw = false; }
// 本物の画面: NODE_PATH=<playwright を入れた node_modules> node --test tests/v3-make.test.js
const views = [
  { name: '日本語', file: 'index.html', w: 793.7, h: 1122.5, made: (n) => `A4 ${n}枚`, info: (n) => `全 ${n}枚`, all: '3枚すべて見る' },
  { name: '英語 A4', file: 'en/index.html', locale: 'en-GB', w: 793.7, h: 1122.5, made: (n) => `${n} pages, A4`, info: (n) => `${n} pages`, all: 'See all 3 pages' },
  { name: '英語 US Letter', file: 'en/index.html', locale: 'en-US', w: 816, h: 1056, made: (n) => `${n} pages, US Letter`, info: (n) => `${n} pages`, all: 'See all 3 pages' },
];
for (const v of views) test(v.name + ': 触っている所が動かない。面・見本の枚数と PDF の枚数が同じ。見本の高さ。原寸', { skip: !hasPw && 'playwright が無い' }, async () => {
  const b = await require('playwright').chromium.launch();
  try {
    for (const [width, height] of [[320, 568], [360, 640], [390, 844], [800, 900], [1024, 768], [1280, 800]]) {
      const p = await b.newPage({ viewport: { width, height }, locale: v.locale || 'ja-JP' });
      await p.route(/^https?:/, (r) => r.abort());
      await p.goto(urlOf(v.file));
      await p.addStyleTag({ content: '* { overflow-anchor: none !important }' });
      const box = (s) => p.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { top: r.top, left: r.left, width: r.width, height: r.height, bottom: r.bottom }; }, s);
      const same = async (name) => {
        const pdf = (await p.pdf({ preferCSSPageSize: true })).toString('latin1').match(/\/Type\s*\/Page\b/g).length;
        assert.equal(await p.textContent('#made'), v.made(pdf), name);
        assert.equal(await p.textContent('#preview-info'), v.info(pdf), name);
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width} ${name}: 横にはみ出さない`);
      };
      const still = async (see, act, name) => {
        await p.locator(see).scrollIntoViewIfNeeded();
        const y = (await box(see)).top;
        await act();
        await p.waitForTimeout(50);
        const z = (await box(see)).top;
        assert.ok(Math.abs(z - y) <= 1, `${width}x${height} ${name}: ${y} → ${z}`);
      };
      await same('開いた時');
      const s = await box('#sheets .sheet');
      if (width < 800) assert.ok(s.height <= 241 && s.height > 230, `見本の高さ ${s.height}`);
      if (width === 390 || width === 1280) assert.ok(s.bottom <= height, `1 枚目の全体が最初の画面に: ${s.bottom}`);
      await still('.tile:has([name="step"][value="2"])', () => p.click('.tile:has([name="step"][value="2"])'), 'くりかえし');
      await still('.tile:has([name="level"][value="hard"])', () => p.click('.tile:has([name="level"][value="hard"])'), 'むずかしい');
      await still('#btn-new', () => p.click('#btn-new'), 'べつの盤面');
      await p.evaluate(() => document.querySelectorAll('.v3-fold details').forEach((d) => { d.open = true; }));
      await still('[name="mode"][value="muki"]', () => p.click('[name="mode"][value="muki"]'), 'カードの種類');
      await still('#big', () => p.click('#big'), '大きいカード');
      await still('#boards', () => p.selectOption('#boards', '3'), '盤面 3 枚');
      await same('盤面 3 枚・大きいカード');
      for (const id of ['part-board', 'part-cards', 'part-answer']) await still('#' + id, () => p.click('#' + id), id);
      assert.equal(await p.locator('#btn-print').isDisabled(), true);
      await still('#part-board', () => p.click('#part-board'), '盤面を戻す');
      await still('#btn-full', async () => {
        await p.click('#btn-full');
        const n = await p.locator('#full .sheet').count();
        assert.equal(await p.textContent('#btn-full'), v.all);
        let f = await box('#full .sheet');
        assert.equal(n, 3);
        assert.equal(await p.locator('#thumbs .sheet:visible').count(), width < 800 ? 0 : 2, '2 枚目からの小さい絵');
        if (width < v.w + 32) {   // はじめは幅に合わせて全体、押すと原寸
          assert.ok(f.width <= width && f.width > width - 40, `幅に合わせる ${f.width}`);
          await p.locator('#full .sheet').first().click({ position: { x: 100, y: 200 } });
          f = await box('#full .sheet');
          assert.ok(Math.abs((f.width * 100) / (width - 32) + f.left - 116) < 6, `押した所が動かない ${f.left}`);
        }
        assert.ok(Math.abs(f.width - v.w) < 2 && Math.abs(f.height - v.h) < 2, `原寸 ${f.width}x${f.height}`);
        await same('原寸を開いたまま');
        await p.click('#full-close');
      }, '原寸を開いて閉じる');
      await p.close();
    }
  } finally { await b.close(); }
});
