// 빈 원고지 PDF 4종 만들기 — 블로그 79번 글(빈 원고지 PDF 무료 다운로드)이 내려받게 하는 파일입니다.
// 사용: node scripts/make-wongoji-pdfs.cjs   → public/worksheets/badasseugi-wongoji-*.pdf
//                                            + blog/images/ready/W79-*.png (글에 넣을 미리보기)
//
// 왜 만드나: 블로그 검색어 1위가 「원고지 pdf」「400자 원고지 pdf」「a4 원고지 pdf」인데
// 지금까지의 PDF 는 문장이 든 받아쓰기 프린트뿐이라, 빈 원고지를 찾아온 사람이 빈손으로 나갔습니다.
//
// 받아쓰기 프린트(make-worksheets.cjs)와 같은 방식 — Chrome 헤드리스로 HTML 을 PDF 로 찍습니다.
// 미리보기는 같은 HTML 의 첫 쪽을 화면으로 찍습니다. 폰 유입이 60%가 넘어 글에서 바로 보여야 합니다.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const sharp = require('sharp');

const GREEN = '#2f6f4f';
const ROOT = path.join(__dirname, '..');

/*
  칸 크기는 쓰는 사람에 맞춥니다.
  10칸   17mm — 1학년이 연필로 쓰기 편한 큰 칸. 십자 점선으로 글자 자리를 잡아 줍니다
  15칸   12mm — 학교 받아쓰기 시험지·앱과 같은 15칸
  200자  13.6mm, 가로 — 20칸 × 10줄. 칸이 커서 저학년 일기·짧은 글에 맞습니다
  400자  9.3mm, 세로 — 20칸 × 20줄. 독후감·글짓기에 쓰는 표준 원고지
*/
const SHEETS = [
  { file: 'badasseugi-wongoji-10.pdf', preview: 'W79-1-wongoji-10', landscape: false, pages: [
    { kind: 'grid', cols: 10, rows: 12, cell: 17, gap: 3, cross: true, title: '원고지 10칸', sub: '큰 칸 · 1학년 글씨 연습과 받아쓰기', who: true },
  ] },
  { file: 'badasseugi-wongoji-15.pdf', preview: 'W79-2-wongoji-15', landscape: false, pages: [
    { kind: 'dictation', title: '받아쓰기 원고지 15칸', sub: '한 줄 15칸 · 학교 받아쓰기 시험지와 같은 칸' },
    { kind: 'grid', cols: 15, rows: 17, cell: 12, gap: 2.5, title: '원고지 15칸 연습장', sub: '받아쓰기 연습 · 틀린 문장 다시 쓰기', who: true },
  ] },
  { file: 'badasseugi-wongoji-200.pdf', preview: 'W79-3-wongoji-200', landscape: true, pages: [
    { kind: 'grid', cols: 20, rows: 10, cell: 13.2, gap: 2.6, count: true, title: '200자 원고지', sub: '20칸 × 10줄 · 일기와 짧은 글', who: true },
  ] },
  { file: 'badasseugi-wongoji-400.pdf', preview: 'W79-4-wongoji-400', landscape: false, pages: [
    { kind: 'grid', cols: 20, rows: 20, cell: 9.2, gap: 2.2, count: true, title: '400자 원고지', sub: '20칸 × 20줄 · 독후감과 글짓기', who: true },
  ] },
];

function gridPage(p) {
  let rows = '';
  for (let r = 0; r < p.rows; r++) {
    let cells = '';
    for (let c = 0; c < p.cols; c++) cells += `<i>${p.cross ? '<s></s><u></u>' : ''}</i>`;
    // 원고지 오른쪽의 글자 수 표시 — 다섯 줄마다(20칸이면 100자) 적어 둡니다. 「몇 자 썼나」를 세지 않게요.
    const mark = p.count && (r + 1) % 5 === 0 ? `<em>${(r + 1) * p.cols}</em>` : '<em></em>';
    rows += `<div class="r">${cells}${mark}</div>`;
  }
  return `<section style="--cell:${p.cell}mm;--gap:${p.gap}mm">
  ${head(p)}
  <div class="grid${p.cross ? ' cross' : ''}">${rows}</div>
  <footer>받아쓰기 공책 · badasseugi.com — 한 칸에 한 글자, 띄어쓰기는 한 칸 비우기</footer></section>`;
}

function dictationPage(p) {
  let rows = '';
  for (let n = 1; n <= 10; n++) {
    rows += `<div class="r num"><b>${n}</b>${'<i></i>'.repeat(15)}</div>`;
  }
  return `<section style="--cell:11.2mm;--gap:5.2mm">
  <header><div><h1>${p.title}</h1><p>${p.sub}</p></div>
  <div class="who">문제지<span>이름 ____________ &nbsp; 날짜 ____월 ____일 &nbsp; 점수 ____ / 10</span></div></header>
  <div class="grid">${rows}</div>
  <p class="tip">한 칸에 한 글자씩, 띄어쓰기는 한 칸을 비워요. 마침표(.)와 쉼표(,)는 칸의 왼쪽 아래에 찍어요.<br>
  문장을 불러 줄 사람이 없으면 받아쓰기 공책 앱(badasseugi.com)이 소리로 읽어 주고 채점까지 해 줘요.</p>
  <footer>받아쓰기 공책 · badasseugi.com</footer></section>`;
}

function head(p) {
  const who = p.who ? `<div class="who"><span>이름 ______________ &nbsp; 날짜 ____월 ____일</span></div>` : '';
  return `<header><div><h1>${p.title}</h1><p>${p.sub}</p></div>${who}</header>`;
}

function html(sheet) {
  const pages = sheet.pages.map((p) => (p.kind === 'dictation' ? dictationPage(p) : gridPage(p))).join('');
  const size = sheet.landscape ? 'A4 landscape' : 'A4';
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><style>
@page{size:${size};margin:12mm 12mm}
*{box-sizing:border-box}
html,body{margin:0;background:#fff}
body{font-family:'Malgun Gothic','맑은 고딕',sans-serif;color:#222}
section{page-break-after:always;display:flex;flex-direction:column;align-items:center}
section:last-child{page-break-after:auto}
header{width:100%;display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid ${GREEN};padding-bottom:5px;margin-bottom:6mm}
h1{margin:0;font-family:'Batang','바탕',serif;font-size:22px;color:${GREEN}}
header p{margin:2px 0 0;font-size:11.5px;color:#666}
.who{text-align:right;font-size:12px;font-weight:bold;color:${GREEN}}.who span{display:block;margin-top:4px;font-weight:normal;color:#444}
.grid{display:flex;flex-direction:column;gap:var(--gap)}
.r{display:flex;align-items:center}
.r i{width:var(--cell);height:var(--cell);border:1.1px solid ${GREEN};margin-left:-1.1px;position:relative;flex:none}
.r i:first-child,.r b+i{margin-left:0}
.r em{width:9mm;font-style:normal;font-size:9px;color:${GREEN};text-align:left;padding-left:1.5mm;align-self:flex-end}
.r.num b{width:8mm;font-size:13px;color:${GREEN}}
.cross i s,.cross i u{position:absolute;border-color:#9cc3b0;border-style:dashed;border-width:0}
.cross i s{left:50%;top:0;bottom:0;border-left-width:0.8px}
.cross i u{top:50%;left:0;right:0;border-top-width:0.8px}
.tip{width:100%;margin-top:6mm;font-size:12px;color:#555;line-height:1.7}
footer{width:100%;margin-top:5mm;font-size:10.5px;color:#777;text-align:center}
</style>${pages}</html>`;
}

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
if (!chrome) throw new Error('Chrome/Edge 가 없습니다');
const out = path.join(ROOT, 'public', 'worksheets');
const ready = path.join(ROOT, 'blog', 'images', 'ready');
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(ready, { recursive: true });

(async () => {
  for (const s of SHEETS) {
    const tmp = path.join(os.tmpdir(), `wg-${Date.now()}.html`);
    fs.writeFileSync(tmp, html(s));
    const url = 'file:///' + tmp.split(path.sep).join('/');
    execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer',
      `--print-to-pdf=${path.join(out, s.file)}`, url], { stdio: 'ignore' });

    // 미리보기: 첫 쪽만 화면 크기로 찍습니다. 여백은 @page 가 아니라 body 안쪽 여백으로 흉내 냅니다.
    const shot = path.join(os.tmpdir(), `wg-${Date.now()}.png`);
    const [w, h] = s.landscape ? [1123, 794] : [794, 1123];
    const first = html({ ...s, pages: [s.pages[0]] }).replace('html,body{margin:0;background:#fff}',
      'html,body{margin:0;background:#fff}body{padding:45px}');
    fs.writeFileSync(tmp, first);
    execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2',
      `--window-size=${w},${h}`, `--screenshot=${shot}`, url], { stdio: 'ignore' });
    // 폰 화면에서 볼 미리보기라 테두리를 둘러 종이처럼 보이게 합니다.
    await sharp(shot).resize({ width: s.landscape ? 1000 : 760 })
      .extend({ top: 2, bottom: 2, left: 2, right: 2, background: '#cfd8d3' })
      .png().toFile(path.join(ready, `${s.preview}.png`));
    fs.unlinkSync(shot);
    fs.unlinkSync(tmp);
    console.log('만듦:', s.file, '· 미리보기', s.preview);
  }
})();
