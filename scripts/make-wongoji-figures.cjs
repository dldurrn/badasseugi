// 원고지 규칙 글(80~82번)에 넣을 그림 — 칸에 실제로 써 놓은 모양을 그립니다.
// 사용: node scripts/make-wongoji-figures.cjs   → blog/images/ready/W8x-*.png
//
// 왜 그림인가: 39번 글은 「나|는|_|학|교」처럼 글자로 칸을 흉내 냈는데, 폰에서는 줄이 꺾여
// 어디가 빈 칸인지 안 보입니다. 따옴표가 칸의 어느 구석에 앉는지는 글자로는 아예 못 보여 줍니다.
//
// 칸 하나를 문자열 하나로 적습니다.
//   ''      빈 칸          '.' ','  왼쪽 아래       '?' '!'  가운데
//   '“' '‘' 오른쪽 위      '”' '’'  왼쪽 위         '.”'    마침표(왼쪽 아래) + 닫는 따옴표(오른쪽 위)
//   '…'     가운데 점 셋   '요.'   글자 + 칸 오른쪽 아래 마침표(줄 끝에서 함께 쓸 때)
//   두 글자 영문·숫자('20' 'pp') 는 한 칸에 작게 나란히
//   앞에 '*' 를 붙이면 빨간 동그라미(짚어 줄 칸), '#' 은 연한 초록(비워 둔 칸 강조)
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const GRID = '#2e7d5b';
const PEN = '#d0453a';
const INK = '#232b33';
const SOFT = '#656f7b';
const SERIF = 'Batang, BatangChe, Gowun Batang, serif';
const SANS = 'Malgun Gothic, Apple SD Gothic Neo, sans-serif';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function cellSvg(tok, x, y, C) {
  let mark = '';
  let t = tok;
  if (t.startsWith('*')) { mark = 'pen'; t = t.slice(1); }
  else if (t.startsWith('#')) { mark = 'fill'; t = t.slice(1); }
  let out = '';
  if (mark === 'fill') out += `<rect x="${x + 3}" y="${y + 3}" width="${C - 6}" height="${C - 6}" fill="#dcefe5"/>`;
  const big = Math.round(C * 0.62);
  const txt = (s, tx, ty, size, anchor = 'middle', font = SERIF) =>
    `<text x="${tx}" y="${ty}" font-family="${font}" font-size="${size}" fill="${INK}" text-anchor="${anchor}">${esc(s)}</text>`;
  if (t === '') { /* 빈 칸 */ }
  else if (t === '.' || t === ',') out += txt(t, x + C * 0.28, y + C * 0.86, big);
  else if (t === '?' || t === '!') out += txt(t, x + C / 2, y + C * 0.72, big);
  else if (t === '“' || t === '‘') out += txt(t, x + C * 0.66, y + C * 0.55, big);
  else if (t === '”' || t === '’') out += txt(t, x + C * 0.34, y + C * 0.55, big);
  else if (t === '.”' || t === '.’') out += txt('.', x + C * 0.26, y + C * 0.86, big) + txt(t.slice(1), x + C * 0.7, y + C * 0.55, big);
  else if (t === '…') out += [0.28, 0.5, 0.72].map((f) => `<circle cx="${x + C * f}" cy="${y + C * 0.55}" r="${C * 0.045}" fill="${INK}"/>`).join('');
  else if ([...t].length === 2 && /[.,]$/.test(t)) out += txt(t[0], x + C * 0.42, y + C * 0.72, big) + `<circle cx="${x + C * 0.86}" cy="${y + C * 0.84}" r="${C * 0.05}" fill="${PEN}"/>`;
  else if (/^[A-Za-z0-9:]{2}$/.test(t)) out += txt(t, x + C / 2, y + C * 0.68, Math.round(C * 0.46), 'middle', SANS);
  else if (/^[A-Za-z0-9:]$/.test(t)) out += txt(t, x + C / 2, y + C * 0.7, Math.round(C * 0.54), 'middle', SANS);
  else out += txt(t, x + C / 2, y + C * 0.73, big);
  if (mark === 'pen') out += `<ellipse cx="${x + C / 2}" cy="${y + C / 2}" rx="${C * 0.5}" ry="${C * 0.47}" fill="none" stroke="${PEN}" stroke-width="3.2"/>`;
  return out;
}

/**
 * rows: [{ label, note, cells: [...] , after }]
 *   label  왼쪽 꼬리표(짧게)   note  격자 아래 한 줄 설명   after  격자 오른쪽 바깥에 쓸 글자(∨ 등)
 */
function figure({ title, cols, cell = 54, labelW = 150, rows, gapNote = 34 }) {
  const C = cell;
  const left = 36 + labelW;
  const top = title ? 92 : 36;
  let y = top;
  let body = '';
  for (const r of rows) {
    const cells = [...r.cells];
    while (cells.length < cols) cells.push('');
    if (cells.length > cols) throw new Error(`칸이 넘칩니다(${cells.length}/${cols}): ${r.cells.join('|')}`);
    if (r.label) {
      body += `<text x="${36}" y="${y + C * 0.64}" font-family="${SANS}" font-size="22" font-weight="700" fill="${r.labelColor || GRID}">${esc(r.label)}</text>`;
    }
    body += `<rect x="${left}" y="${y}" width="${C * cols}" height="${C}" fill="#ffffff" stroke="${GRID}" stroke-width="2.6"/>`;
    for (let c = 1; c < cols; c++) body += `<line x1="${left + c * C}" y1="${y}" x2="${left + c * C}" y2="${y + C}" stroke="${GRID}" stroke-width="1.6"/>`;
    cells.forEach((t, c) => { body += cellSvg(t, left + c * C, y, C); });
    if (r.after) body += `<text x="${left + cols * C + 10}" y="${y + C * 0.7}" font-family="${SANS}" font-size="${C * 0.6}" font-weight="700" fill="${PEN}">${esc(r.after)}</text>`;
    y += C;
    if (r.note) {
      body += `<text x="${left}" y="${y + 26}" font-family="${SANS}" font-size="19" fill="${SOFT}">${esc(r.note)}</text>`;
      y += gapNote;
    }
    y += r.tight ? 4 : 18;
  }
  const W = left + C * cols + (rows.some((r) => r.after) ? 60 : 36);
  const H = y + 18;
  const head = title
    ? `<text x="36" y="58" font-family="${SERIF}" font-size="30" font-weight="700" fill="${INK}">${esc(title)}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#fbfaf6"/>${head}${body}</svg>`;
}

const S = (s) => [...s].map((ch) => (ch === ' ' ? '' : ch)); // 한글 문장 → 칸(공백은 빈 칸)

const FIGS = {
  /* ---------- 80번 · 따옴표와 문장부호 ---------- */
  'W80-1-punct-place': {
    title: '문장부호가 앉는 자리', cols: 12, rows: [
      { label: '마침표', cells: [...S('나는 학교에 가요'), '*.'], note: '마침표는 칸의 왼쪽 아래' },
      { label: '쉼표', cells: [...S('사과'), '*,', ...S('배를 먹어요'), '.'], note: '쉼표 뒤는 비우지 않고 바로 이어 써요' },
      { label: '물음표', cells: [...S('뭐 해'), '*?', '#', ...S('놀자'), '!'], note: '물음표·느낌표는 가운데, 뒤에 한 칸 비우기' },
    ],
  },
  'W80-2-dialogue': {
    title: '대화(큰따옴표)는 이렇게', cols: 15, labelW: 120, rows: [
      { label: '서술', cells: S('동생이 나를 불렀다.'), tight: true },
      { label: '대화', cells: ['#', '*“', ...S('형,같이 놀자'), '*.”'], note: '줄을 바꾸고 첫 칸을 비운 뒤 둘째 칸에 여는 따옴표', tight: false },
      { label: '대화', cells: ['#', '“', ...S('오늘 눈이 많이 와서 밖')], tight: true },
      { label: '', cells: ['#', ...S('에서 놀 수 있어'), '.”'], note: '대화가 다음 줄로 넘어가도 첫 칸을 비워요' },
      { label: '서술', cells: S('하고 웃으며 말했다.'), note: '대화 뒤 이어지는 말은 다음 줄 첫 칸부터' },
    ],
  },
  'W80-3-line-end': {
    title: '줄 끝에 문장부호가 걸리면', cols: 10, labelW: 120, rows: [
      { label: '바른 예', cells: [...S('강아지가 갑자기 짖')], tight: true },
      { label: '', cells: [...S('어서 깜짝 놀랐어'), '요.'], note: '마지막 칸에 글자와 마침표를 함께 써요' },
      { label: '틀린 예', labelColor: '#d0453a', cells: ['*.', ...S('다음 줄로')], note: '다음 줄 첫 칸에 마침표만 따로 쓰지 않아요' },
      { label: '말줄임', cells: [...S('글쎄'), '*…', '*…', '.'], note: '말줄임표는 두 칸에 점 세 개씩' },
    ],
  },

  /* ---------- 81번 · 숫자와 영어 ---------- */
  'W81-1-numbers': {
    title: '숫자는 한 칸에 두 자씩', cols: 12, rows: [
      { label: '날짜', cells: ['*20', '*26', '년', '', '*12', '월', '', '*25', '일'], note: '2026 → 20 | 26 두 칸, 12 → 한 칸' },
      { label: '한 자리', cells: ['*3', ...S('학년 2반')], note: '한 자리 숫자는 한 칸에 하나' },
      { label: '단위', cells: [...S('키가 '), '*30', '*cm', '', ...S('컸어요'), '.'], note: '숫자와 단위는 붙여 써요 · 소문자 cm 은 한 칸' },
      { label: '한글 수', cells: S('사과 세 개,두 명'), note: '한글로 쓴 수는 글자마다 한 칸' },
    ],
  },
  'W81-2-english': {
    title: '영어는 대문자 한 자, 소문자 두 자', cols: 12, rows: [
      { label: '대문자', cells: ['*T', '*V', ...S('를 봐요'), '.'], note: 'TV → T | V (대문자는 한 칸에 한 자)' },
      { label: '소문자', cells: ['A', '*pp', '*le', ...S('은 사과'), '.'], note: 'Apple → A | pp | le (소문자는 한 칸에 두 자)' },
      { label: '낱말 사이', cells: ['O', '#', 'K', ...S('라고 했어')], note: '영어 낱말 사이도 한 칸 비워요' },
    ],
  },

  /* ---------- 82번 · 일기와 독후감 ---------- */
  'W82-1-book-report': {
    title: '독후감 첫머리 (400자 원고지)', cols: 20, cell: 40, labelW: 96, gapNote: 30, rows: [
      { label: '1줄', cells: [], note: '첫 줄은 비워요', tight: true },
      { label: '2줄', cells: ['', '', '', '', '*『', ...S('꼬마 눈사람'), '*』', ...S('을 읽고')], note: '제목은 가운데에 (책 제목은 『 』 를 한 칸씩)', tight: true },
      { label: '3줄', cells: ['', '', '', '', '', ...S('행복초등학교 2학년 3반'), '#', '#'], tight: true },
      { label: '4줄', cells: [...Array(15).fill(''), ...S('김하늘'), '#', '#'], note: '학교·이름은 오른쪽, 끝에서 두 칸 비우기', tight: true },
      { label: '5줄', cells: [], note: '이름 다음 한 줄 비우기', tight: true },
      { label: '6줄', cells: ['*', ...S('방학 동안 이 책을 읽었다.눈사람이')], after: '∨', note: '문단을 시작할 때 첫 칸을 비워요(들여쓰기) · 줄 끝 띄어쓰기는 ∨', tight: true },
      { label: '7줄', cells: S('녹지 않으려고 애쓰는 모습이 좋았다.'), tight: true },
    ],
  },
  'W82-2-diary': {
    title: '일기 첫머리', cols: 20, cell: 40, labelW: 96, gapNote: 30, rows: [
      { label: '날짜', cells: ['20', '26', '년', '', '12', '월', '', '24', '일', '', ...S('목요일 눈')], note: '첫 줄에 날짜·요일·날씨', tight: true },
      { label: '제목', cells: ['', '', '', '', '', '', ...S('눈사람 만들기')], note: '제목은 가운데에', tight: true },
      { label: '본문', cells: ['*', ...S('아침에 일어나니 밖이 하얬다.동생과')], after: '∨', note: '본문은 첫 칸을 비우고 시작 · 마침표 뒤는 비우지 않고 이어 써요', tight: true },
      { label: '', cells: S('눈사람을 만들었다.'), note: '줄 끝에서 띄어 쓸 자리는 ∨ 로 표시하고 다음 줄 첫 칸부터', tight: true },
    ],
  },
};

(async () => {
  const ready = path.join(__dirname, '..', 'blog', 'images', 'ready');
  fs.mkdirSync(ready, { recursive: true });
  const only = process.argv[2];
  for (const [name, spec] of Object.entries(FIGS)) {
    if (only && !name.startsWith(only)) continue;
    await sharp(Buffer.from(figure(spec))).png().toFile(path.join(ready, `${name}.png`));
    console.log('그림:', name);
  }
})();
