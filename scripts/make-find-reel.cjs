/*
  「틀린 곳 찾기」 릴스를 만듭니다. 원고지에 틀린 문장 + 바른 문장을 읽어 주는 목소리(TTS).
    node scripts/make-find-reel.cjs              REELS 전부
    node scripts/make-find-reel.cjs --reel=1     한 편만
    node scripts/make-find-reel.cjs --out=12차-틀린곳찾기

  결과: channels/instagram/릴스/<--out, 기본 12차-틀린곳찾기>/<이름>.mp4 · <이름>_표지.png

  **왜 make-reel.cjs 와 따로인가.** 그쪽은 「빈칸 + 보기 고르기」 뼈대이고 이쪽은
  「다 쓴 문장 + 한 칸 짚기」라 장면이 하나도 겹치지 않습니다. 같은 파일에 넣으면
  장면마다 「이 형식이면」 분기가 생깁니다. 색·글꼴은 make-cards.cjs 것을 그대로 씁니다.

  **목소리를 영상 안에 넣는 이유.** PC 웹으로 올리면 인스타 음원을 고를 수 없습니다.
  음원이 없으면 소리 켜고 보는 사람에게 영상이 비어 보이는데, 목소리가 그 자리를 채웁니다.
  그리고 이 형식의 요점이 「소리로는 맞는데 글자가 틀렸다」라서, **바른 문장을 그대로
  읽어 줘도 정답이 새지 않습니다** — 오히려 그 말을 소리로 증명합니다.
  소리를 끄고 보는 사람도 많으므로 목소리 없이도 화면만으로 이해되게 그립니다.

  TTS 는 앱과 같은 합성 코드(src/lib/tts-engines.ts)를 씁니다. 키는 .env.local 에서 읽습니다.
  만든 소리는 임시 폴더에 문장별로 담아 두어 다시 뽑을 때 돈이 안 듭니다.
*/
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const sharp = require('sharp');
const ffmpeg = require('ffmpeg-static');
const {
  W, PAPER, INK, INK_SOFT, INK_FAINT, GRID, GRID_DEEP, GRID_FAINT, GRID_TINT, PEN, PEN_TINT,
  SERIF, SANS, widthOf, esc,
} = require('./make-cards.cjs');

const H = 1920;
const PAD = 84;
const FPS = 30;
const ROOT = path.join(__dirname, '..');

/*
  편마다 적는 것.
  - wrong: 원고지에 적힌(틀린) 문장. right: 바른 문장 — 목소리는 이것을 읽습니다.
  - 두 문장은 **글자 수가 같아야** 합니다. 틀린 칸 하나만 바뀌어야 짚을 자리가 정해집니다.
  - hook: 첫 화면 두 줄. 둘째 줄이 크고 빨갛게 나옵니다.
  - why: 마지막 장면 한 줄 설명.
*/
const REELS = [
  {
    file: '1_희한한',
    wrong: '참 희안한 일이 생겼어요.',
    right: '참 희한한 일이 생겼어요.',
    hook: ['소리 내어 읽으면 맞는데', '글자 하나가 틀렸어요'],
    why: '「희한」에 「하다」가 붙은 말이에요',
    label: '틀린 곳 찾기',
    tail: '초등 아들 받아쓰기 봐주다 만들었습니다 🐸',
  },
  /* 아이 수준 셋 + 어른 하나. 둘째 줄은 「글자 하나가 틀렸어요」로 묶어 시리즈로 읽히게 하고 첫 줄만 장면을 바꿉니다. */
  {
    file: '2_좋아요',
    wrong: '고양이가 너무 조아요.',
    right: '고양이가 너무 좋아요.',
    hook: ['아이 일기장에서 찾았어요', '글자 하나가 틀렸어요'],
    why: '「좋다」의 ㅎ 받침은 소리가 안 나도 써요',
    label: '틀린 곳 찾기',
    tail: '초등 1·2학년 받아쓰기 · 맞춤법',
  },
  {
    file: '3_갔다',
    wrong: '어제 공원에 같다.',
    right: '어제 공원에 갔다.',
    hook: ['그림일기 첫 줄부터', '글자 하나가 틀렸어요'],
    why: '다녀온 일은 「갔다」, 똑같다는 「같다」예요',
    // 「같다」는 있는 말이라 「틀린 표기」라고 하면 거짓말이 됩니다(make-reel.cjs 의 comparePair 와 같은 이유).
    labels: ['이 문장에선 틀려요', '이 문장에선 맞아요'],
    label: '틀린 곳 찾기',
    tail: '초등 1·2학년 받아쓰기 · 맞춤법',
  },
  {
    file: '4_꺾었어요',
    wrong: '동생이 꽃을 꺽었어요.',
    right: '동생이 꽃을 꺾었어요.',
    hook: ['받아쓰기 숙제에서', '글자 하나가 틀렸어요'],
    why: '「꺾다」는 받침이 ㄲ이에요',
    label: '틀린 곳 찾기',
    tail: '초등 1·2학년 받아쓰기 · 맞춤법',
  },
  {
    file: '5_어이없는',
    wrong: '정말 어의없는 일이에요.',
    right: '정말 어이없는 일이에요.',
    hook: ['카톡 보내기 직전에', '글자 하나가 틀렸어요'],
    why: '「어이없다」가 한 낱말이에요',
    label: '틀린 곳 찾기',
    tail: '초등 아들 받아쓰기 봐주다 만들었습니다 🐸',
  },
];

/* ---------------- 시간표 ---------------- */
const TIMELINE = [
  { name: 'hook', dur: 2.4 },   // 문장과 훅이 0초에 같이 뜹니다(첫 화면에 문제가 있어야 안 넘깁니다)
  { name: 'listen', dur: 3.2 }, // 목소리가 바른 문장을 읽음
  { name: 'count', dur: 3.0 },  // 3·2·1
  { name: 'reveal', dur: 3.2 }, // 빨간 동그라미 → 바른 글자
  { name: 'why', dur: 3.4 },    // 틀린 표기 / 바른 표기
];
const DURATION = TIMELINE.reduce((a, s) => a + s.dur, 0);
const startOf = (n) => { let t = 0; for (const s of TIMELINE) { if (s.name === n) return t; t += s.dur; } return null; };
const TTS_AT = startOf('listen') + 0.35;

/* ---------------- 그리기 도구 ---------------- */
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (p) => 1 - Math.pow(1 - p, 3);
const fadeG = (o, inner) => `<g opacity="${clamp01(o).toFixed(3)}">${inner}</g>`;
const rise = (a, inner, px = 24) => `<g transform="translate(0 ${((1 - clamp01(a)) * px).toFixed(1)})">${fadeG(a, inner)}</g>`;
const at = (t, start, dur = 0.3) => easeOut(clamp01((t - start) / dur));

function fit(text, y, size, { color = INK, font = SERIF, weight = 400, maxW = W - PAD * 2 } = {}) {
  let s = size;
  while (widthOf(text, s) > maxW && s > 28) s -= 2;
  return `<text x="${W / 2}" y="${y}" xml:space="preserve" font-family="${font}" font-size="${s}"
          font-weight="${weight}" fill="${color}" text-anchor="middle">${esc(text)}</text>`;
}

function backdrop() {
  const s = 108;
  let out = '';
  for (let x = 0; x <= W; x += s) out += `<line x1="${x}" y1="0" x2="${x}" y2="${H}"/>`;
  for (let y = 0; y <= H; y += s) out += `<line x1="0" y1="${y}" x2="${W}" y2="${y}"/>`;
  return `<g stroke="${GRID}" stroke-width="1.5" opacity="0.05">${out}</g>`;
}

function labelPill(text, y = 240) {
  const w = widthOf(text, 32) + 64;
  return `<rect x="${(W - w) / 2}" y="${y}" width="${w}" height="64" rx="32" fill="${PEN_TINT}"/>
  <text x="${W / 2}" y="${y + 43}" font-family="${SANS}" font-size="32" font-weight="700" fill="${PEN}" text-anchor="middle">${esc(text)}</text>`;
}

function frame(inner, reel, { tail = true } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="${PAPER}"/>${backdrop()}
  <rect x="0" y="0" width="${W}" height="14" fill="${GRID}"/>
  ${labelPill(reel.label)}
  ${inner}
  ${tail ? `<text x="${W / 2}" y="1396" font-family="${SANS}" font-size="31" fill="${INK_SOFT}" text-anchor="middle">${esc(reel.tail)}</text>` : ''}
  <text x="${W / 2}" y="1450" font-family="${SANS}" font-size="34" fill="${INK_FAINT}" text-anchor="middle">@badasseugi_note</text>
</svg>`;
}

/*
  원고지. 영상에서는 한 줄 15칸이면 칸이 60px 라 폰에서 글자가 안 보입니다.
  그래서 **한 줄 7칸**으로 접습니다 — 원고지는 칸이 차면 다음 줄로 넘어가는 물건이라
  접어도 원고지로 읽힙니다. 쉼표·마침표 뒤 공백은 원고지 규칙대로 흡수합니다.
*/
const COLS = 7;
const CELL = 124;
const GRID_X = (W - COLS * CELL) / 2;
const GRID_Y = 720;
const toCells = (s) => [...s.replace(/([,.]) /g, '$1')];
const cellPos = (i) => ({ x: GRID_X + (i % COLS) * CELL, y: GRID_Y + Math.floor(i / COLS) * CELL });

function wongoji(chars, { fixed = -1, fixP = 0, mark = -1, markP = 0 } = {}) {
  const rows = Math.ceil(chars.length / COLS);
  let out = '';
  for (let i = 0; i < rows * COLS; i++) {
    const { x, y } = cellPos(i);
    const ch = chars[i] ?? '';
    const isFix = i === fixed && fixP > 0;
    out += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" fill="${isFix ? GRID_TINT : '#ffffff'}" stroke="${GRID}" stroke-width="3"/>`;
    out += `<line x1="${x + CELL / 2}" y1="${y + 8}" x2="${x + CELL / 2}" y2="${y + CELL - 8}" stroke="${GRID_FAINT}" stroke-width="1.5" stroke-dasharray="6 6"/>`;
    out += `<line x1="${x + 8}" y1="${y + CELL / 2}" x2="${x + CELL - 8}" y2="${y + CELL / 2}" stroke="${GRID_FAINT}" stroke-width="1.5" stroke-dasharray="6 6"/>`;
    if (!ch.trim()) continue;
    const punct = /[.,]/.test(ch);
    const tx = punct ? x + 28 : x + CELL / 2;
    const ty = punct ? y + CELL - 18 : y + CELL / 2 + 30;
    if (isFix) {
      // 틀린 글자가 빠지고 바른 글자가 들어옵니다(초록 = 정답).
      out += fadeG(1 - fixP, `<text x="${tx}" y="${ty}" font-family="${SERIF}" font-size="84" fill="${INK}" text-anchor="middle">${esc(ch)}</text>`);
    } else {
      out += `<text x="${tx}" y="${ty}" font-family="${SERIF}" font-size="84" fill="${INK}" text-anchor="middle">${esc(ch)}</text>`;
    }
  }
  if (mark >= 0 && markP > 0) {
    // 빨간 펜 동그라미 — 한 획으로 그려집니다. 다 그려진 채로 뜨면 도장이지 채점이 아닙니다.
    const { x, y } = cellPos(mark);
    const r = CELL * 0.62;
    const C = 2 * Math.PI * r;
    out += `<circle cx="${x + CELL / 2}" cy="${y + CELL / 2}" r="${r}" fill="none" stroke="${PEN}" stroke-width="10"
      stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - markP)).toFixed(1)}"
      transform="rotate(-100 ${x + CELL / 2} ${y + CELL / 2})"/>`;
  }
  return { svg: out, bottom: GRID_Y + rows * CELL };
}

function fixedText(reel, i, p) {
  if (p <= 0) return '';
  const { x, y } = cellPos(i);
  const ch = toCells(reel.right)[i];
  return fadeG(p, `<text x="${x + CELL / 2}" y="${y + CELL / 2 + 30}" font-family="${SERIF}" font-size="84" font-weight="700" fill="${GRID_DEEP}" text-anchor="middle">${esc(ch)}</text>`);
}

/** 스피커 표시. 이모지는 이 PC 글꼴에서 흑백으로 나와 직접 그립니다. */
function speaker(cx, cy, p) {
  const waves = [0, 1, 2].map((k) => {
    const on = 0.5 + 0.5 * Math.sin(p * 10 - k * 1.2);
    return `<path d="M ${cx + 30 + k * 22} ${cy - 26 - k * 12} q ${18 + k * 8} ${26 + k * 12} 0 ${52 + k * 24}" fill="none" stroke="${GRID}" stroke-width="7" stroke-linecap="round" opacity="${(0.35 + 0.65 * on).toFixed(2)}"/>`;
  }).join('');
  return `<path d="M ${cx - 40} ${cy - 18} h 26 l 32 -28 v 92 l -32 -28 h -26 z" fill="${GRID}"/>${waves}`;
}

/* ---------------- 장면 ---------------- */
function scene(reel, t) {
  const wrongCells = toCells(reel.wrong);
  const idx = wrongCells.findIndex((c, i) => c !== toCells(reel.right)[i]);
  const s = (n) => t - startOf(n);
  const hookY1 = 520, hookY2 = 620;
  let inner = '';

  const reveal = s('reveal');
  const markP = reveal >= 0 ? at(reveal, 0.1, 0.55) : 0;
  const fixP = reveal >= 0 ? at(reveal, 0.9, 0.4) : 0;
  const g = wongoji(wrongCells, { mark: idx, markP, fixed: idx, fixP });
  const below = g.bottom + 110;

  if (t < startOf('reveal')) {
    // 훅: 문장 위에 두 줄. 0초부터 떠 있어야 합니다.
    inner += fit(reel.hook[0], hookY1, 50, { font: SANS, color: INK_SOFT });
    inner += fit(reel.hook[1], hookY2, 72, { font: SANS, weight: 700, color: PEN });
  } else {
    inner += rise(at(reveal, 0, 0.3), fit('여기가 틀렸어요', hookY2 - 20, 72, { font: SANS, weight: 700, color: PEN }));
  }
  inner += g.svg + fixedText(reel, idx, fixP);

  if (t >= startOf('listen') && t < startOf('count')) {
    const p = s('listen');
    inner += rise(at(p, 0, 0.3), `${speaker(W / 2 - 250, below, p)}
      <text x="${W / 2 - 125}" y="${below + 18}" font-family="${SANS}" font-size="48" font-weight="700" fill="${GRID_DEEP}" text-anchor="start">소리로 들으면 맞아요</text>`);
  }
  if (t >= startOf('count') && t < startOf('reveal')) {
    const p = s('count');
    const n = 3 - Math.floor(p);
    inner += fit('어디가 틀렸을까요?', below, 56, { font: SANS, weight: 700, color: INK });
    const cy = below + 150, r = 74, C = 2 * Math.PI * r;
    inner += `<circle cx="${W / 2}" cy="${cy}" r="${r}" fill="none" stroke="${GRID_FAINT}" stroke-width="12"/>
      <circle cx="${W / 2}" cy="${cy}" r="${r}" fill="none" stroke="${GRID}" stroke-width="12" stroke-linecap="round"
        stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * clamp01(p / 3)).toFixed(1)}" transform="rotate(-90 ${W / 2} ${cy})"/>
      <text x="${W / 2}" y="${cy + 30}" font-family="${SANS}" font-size="84" font-weight="700" fill="${INK}" text-anchor="middle">${Math.max(1, n)}</text>`;
  }
  if (t >= startOf('reveal') && t < startOf('why')) {
    const ch = toCells(reel.right)[idx];
    inner += rise(at(reveal, 1.2, 0.35), fit(`「${wrongCells[idx]}」${((wrongCells[idx].charCodeAt(0) - 0xac00) % 28) ? '이' : '가'} 아니라 「${ch}」`, below + 10, 60, { weight: 700, color: GRID_DEEP }));
  }
  if (t >= startOf('why')) {
    const p = s('why');
    // 비교 상자에는 낱말만 — 문장 끝 마침표가 따라오면 「조아요.」처럼 군더더기가 됩니다.
    const wWord = reel.wrong.split(' ').find((w, i) => w !== reel.right.split(' ')[i]).replace(/[.,!?]+$/, '');
    const rWord = reel.right.split(' ').find((w, i) => w !== reel.wrong.split(' ')[i]).replace(/[.,!?]+$/, '');
    const y = g.bottom + 50, cw = (W - PAD * 2) / 2, lx = PAD + cw / 2, rx = PAD + cw + cw / 2;
    const lw = widthOf(wWord, 66) + 24;
    inner += rise(at(p, 0, 0.3), `
      <rect x="${PAD}" y="${y}" width="${W - PAD * 2}" height="250" rx="30" fill="#ffffff" stroke="${GRID_FAINT}" stroke-width="2.5"/>
      <line x1="${W / 2}" y1="${y + 40}" x2="${W / 2}" y2="${y + 210}" stroke="${GRID_FAINT}" stroke-width="2"/>
      <text x="${lx}" y="${y + 140}" font-family="${SERIF}" font-size="66" font-weight="700" fill="${INK_SOFT}" text-anchor="middle">${esc(wWord)}</text>
      <line x1="${lx - lw / 2}" y1="${y + 118}" x2="${lx + lw / 2}" y2="${y + 118}" stroke="${PEN}" stroke-width="7" stroke-linecap="round"/>
      <text x="${lx}" y="${y + 200}" font-family="${SANS}" font-size="32" font-weight="700" fill="${PEN}" text-anchor="middle">${esc((reel.labels || [])[0] || '틀린 표기')}</text>
      <text x="${rx}" y="${y + 140}" font-family="${SERIF}" font-size="66" font-weight="700" fill="${GRID_DEEP}" text-anchor="middle">${esc(rWord)}</text>
      <text x="${rx}" y="${y + 200}" font-family="${SANS}" font-size="32" font-weight="700" fill="${GRID}" text-anchor="middle">${esc((reel.labels || [])[1] || '바른 표기')}</text>`);
    inner += rise(at(p, 0.4, 0.3), fit(reel.why, y + 320, 46, { font: SANS, weight: 700, color: INK }));
  }
  // 마지막 장면은 설명 한 줄이 꼬리글 자리까지 내려와 붙어 보여서 꼬리글을 뺍니다.
  return frame(inner, reel, { tail: t < startOf('why') });
}

/* ---------------- 소리 ---------------- */
async function ttsFile(text) {
  const dir = path.join(os.tmpdir(), 'find-reel-tts');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, crypto.createHash('md5').update(text).digest('hex') + '.mp3');
  if (fs.existsSync(file)) return file;
  process.loadEnvFile(path.join(ROOT, '.env.local'));
  const { pickEngines } = await import('../src/lib/tts-engines.ts');
  const engine = pickEngines('auto')[0];
  if (!engine) throw new Error('음성 키가 없습니다(.env.local)');
  const r = await engine.synthesize({ text, rate: 1, voice: engine.defaultVoice, gapMs: 0 });
  fs.writeFileSync(file, Buffer.from(r.audio));
  console.log(`  목소리: ${engine.name} · ${text}`);
  return file;
}

function sfxList() {
  const out = [];
  const c = startOf('count');
  for (let i = 0; i < 3; i++) out.push({ at: c + i, freq: 1200, dur: 0.07, vol: 0.5 });
  const r = startOf('reveal');
  out.push({ at: r + 0.15, freq: 300, dur: 0.18, vol: 0.35 }); // 펜이 닿는 낮은 소리
  out.push({ at: r + 0.95, freq: 880, dur: 0.5, vol: 0.42 }); // 딩(바른 글자가 들어올 때)
  out.push({ at: r + 0.95, freq: 1320, dur: 0.5, vol: 0.3 });
  return out;
}

function encode(dir, tts, out) {
  const SFX = sfxList();
  const args = ['-y', '-framerate', String(FPS), '-i', path.join(dir, '%04d.png'),
    '-f', 'lavfi', '-i', `anullsrc=r=44100:cl=mono:d=${DURATION}`, '-i', tts];
  for (const s of SFX) args.push('-f', 'lavfi', '-i', `sine=f=${s.freq}:d=${s.dur}:r=44100`);
  const parts = SFX.map((s, i) => `[${i + 3}:a]volume=${s.vol},afade=t=out:st=0:d=${s.dur},adelay=${Math.round(s.at * 1000)}[s${i}]`);
  // 효과음은 섞은 뒤 키우고(make-reel 과 같음), 목소리는 따로 얹습니다 — 같이 키우면 목소리가 찌그러집니다.
  parts.push(`[1:a]${SFX.map((_, i) => `[s${i}]`).join('')}amix=inputs=${SFX.length + 1}:normalize=0:duration=first,volume=8[fx]`);
  parts.push(`[2:a]aresample=44100,aformat=channel_layouts=mono,volume=1.6,adelay=${Math.round(TTS_AT * 1000)}[v]`);
  parts.push(`[fx][v]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.85[a]`);
  args.push('-filter_complex', parts.join(';'), '-map', '0:v', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '128k', '-t', String(DURATION), out);
  execFileSync(ffmpeg, args, { stdio: 'pipe' });
}

function appendOutro(body, outro, out) {
  const norm = `fps=${FPS},format=yuv420p,setsar=1`;
  const aud = 'aresample=48000,aformat=channel_layouts=stereo';
  execFileSync(ffmpeg, ['-y', '-i', body, '-i', outro, '-filter_complex',
    `[0:v]${norm}[v0];[1:v]${norm}[v1];[v0][v1]concat=n=2:v=1:a=0[v];[0:a]${aud}[a0];[1:a]${aud}[a1];[a0][a1]concat=n=2:v=0:a=1[a]`,
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-r', String(FPS), '-c:a', 'aac', '-b:a', '128k', out], { stdio: 'pipe' });
}

(async () => {
  const outName = (process.argv.find((a) => a.startsWith('--out=')) || '').slice(6) || '12차-틀린곳찾기';
  const pick = Number((process.argv.find((a) => a.startsWith('--reel=')) || '').slice(7)) || 0;
  const outDir = path.join(ROOT, 'channels', 'instagram', '릴스', outName);
  fs.mkdirSync(outDir, { recursive: true });
  const outro = path.join(ROOT, 'channels', 'instagram', '아웃트로', 'outro_badasseugi.mp4');

  for (const reel of pick ? [REELS[pick - 1]] : REELS) {
    const a = toCells(reel.wrong), b = toCells(reel.right);
    if (a.length !== b.length) throw new Error(`${reel.file}: 두 문장의 칸 수가 다릅니다`);
    if (a.filter((c, i) => c !== b[i]).length !== 1) throw new Error(`${reel.file}: 다른 칸이 꼭 하나여야 합니다`);

    process.stdout.write(`${reel.file}  `);
    const tts = await ttsFile(reel.right);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'find-reel-'));
    try {
      const total = Math.round(DURATION * FPS);
      let lastSvg = null, lastBuf = null;
      for (let i = 0; i < total; i++) {
        const svg = scene(reel, i / FPS);
        if (svg !== lastSvg) { lastBuf = await sharp(Buffer.from(svg)).png({ compressionLevel: 1 }).toBuffer(); lastSvg = svg; }
        fs.writeFileSync(path.join(tmp, String(i).padStart(4, '0') + '.png'), lastBuf);
      }
      await sharp(Buffer.from(scene(reel, 1.0))).png().toFile(path.join(outDir, `${reel.file}_표지.png`));
      const body = path.join(tmp, 'body.mp4');
      encode(tmp, tts, body);
      const dest = path.join(outDir, `${reel.file}.mp4`);
      if (fs.existsSync(outro)) appendOutro(body, outro, dest); else fs.copyFileSync(body, dest);
      // 네이버 클립·유튜브 쇼츠용도 같이 — 끝 아웃트로만 그 채널 말투로 바꿉니다(make-reel.cjs 와 같은 자리).
      for (const [dir, file] of [['naver-clip', 'outro_naver.mp4'], ['youtube-shorts', 'outro_youtube.mp4']]) {
        const o = path.join(ROOT, 'channels', 'instagram', '아웃트로', file);
        if (!fs.existsSync(o)) continue;
        const d = path.join(ROOT, 'channels', dir, outName);
        fs.mkdirSync(d, { recursive: true });
        appendOutro(body, o, path.join(d, reel.file + '.mp4'));
      }
      console.log(`완료 → ${path.relative(ROOT, dest)} (${DURATION.toFixed(1)}초 + 아웃트로)`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
})().catch((e) => { console.error(e); process.exit(1); });
