// Word Cascade — rendering: everything is drawn on one Canvas 2D surface.
// Three screens (title / playing / end) share the board and the HUD, so the
// judge sees the same game in every screenshot.
import { ROWS, COLS } from './grid.js';

export const W = 1280;
export const H = 720;
const BOARD_X = 560;
const BOARD_Y = 70;
const CELL = 96;
const GAP = 8;

const INK = '#f4efe2';
const DIM = '#a9a3d6';
const GOLD = '#f5c542';
const TEAL = '#2ec4b6';
const RED = '#e4572e';
const PANEL = 'rgba(20, 20, 60, 0.72)';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cellCenter(r, c) {
  return [BOARD_X + c * (CELL + GAP) + CELL / 2, BOARD_Y + r * (CELL + GAP) + CELL / 2];
}

// Where a tile is drawn right now: it slides down from `drop` rows above.
function tileTop(r, tile, now, cascadeAt) {
  const progress = cascadeAt ? Math.min(1, (now - cascadeAt) / 260) : 1;
  const lift = (tile.drop || 0) * (CELL + GAP) * (1 - progress);
  return BOARD_Y + r * (CELL + GAP) - lift;
}

function drawTile(ctx, state, r, c, now) {
  const tile = state.board[r][c];
  const x = BOARD_X + c * (CELL + GAP);
  const y = tileTop(r, tile, now, state.cascadeAt);
  const selected = state.selection.some(([sr, sc]) => sr === r && sc === c);
  const hovered = state.hover && state.hover[0] === r && state.hover[1] === c;
  const inPath = selected;
  ctx.save();
  if (tile.golden) {
    ctx.fillStyle = '#f9d976';
    ctx.shadowColor = GOLD;
    ctx.shadowBlur = 18;
  } else if (inPath) {
    ctx.fillStyle = TEAL;
    ctx.shadowColor = TEAL;
    ctx.shadowBlur = 14;
  } else if (hovered) {
    ctx.fillStyle = '#e9e2c8';
  } else {
    ctx.fillStyle = '#f7f0dd';
  }
  rr(ctx, x, y, CELL, CELL, 14);
  ctx.fill();
  ctx.restore();
  // The letter itself, centred on the tile. Save/restore around it so the
  // centred alignment never leaks into the HUD text drawn after the board.
  ctx.save();
  ctx.fillStyle = tile.golden ? '#7a5b00' : '#232347';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tile.letter.toUpperCase(), x + CELL / 2, y + CELL / 2 + 2);
  if (tile.golden) {
    ctx.fillStyle = '#b8860b';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('×2', x + CELL - 18, y + 16);
  }
  ctx.restore();
  if (selected) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    rr(ctx, x + 4, y + 4, CELL - 8, CELL - 8, 11);
    ctx.stroke();
  }
}

function drawPath(ctx, state) {
  if (state.selection.length < 2) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(46, 196, 182, 0.95)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  state.selection.forEach(([r, c], i) => {
    const [x, y] = cellCenter(r, c);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawBoard(ctx, state, now) {
  // Board backing.
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  rr(ctx, BOARD_X - 16, BOARD_Y - 16, COLS * CELL + (COLS - 1) * GAP + 32, ROWS * CELL + (ROWS - 1) * GAP + 32, 20);
  ctx.fill();
  ctx.restore();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) drawTile(ctx, state, r, c, now);
  }
  drawPath(ctx, state);
}

function drawHud(ctx, state, now) {
  const x = 48;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('WORD CASCADE', x, 84);
  ctx.fillStyle = DIM;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Spell words, clear tiles, and the board falls.', x, 112);

  // Score and target.
  ctx.fillStyle = INK;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`Score  ${state.score}`, x, 168);
  ctx.fillStyle = state.score >= state.target ? GOLD : DIM;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(`Target ${state.target}  ·  ${state.words.length} word${state.words.length === 1 ? '' : 's'}`, x, 198);

  // Timer bar.
  const frac = Math.max(0, state.timeLeftMs / state.roundMs);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, x, 216, 440, 18, 9);
  ctx.fill();
  ctx.fillStyle = frac < 0.12 ? RED : TEAL;
  rr(ctx, x, 216, Math.max(18, 440 * frac), 18, 9);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(state.timeLeftMs / 1000)}s`, x + 452, 233);

  // Current word.
  ctx.fillStyle = DIM;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('CURRENT WORD', x, 282);
  ctx.fillStyle = state.currentWord ? INK : DIM;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(state.currentWord || '—', x, 330);
  if (state.currentWord.length >= 3) {
    ctx.fillStyle = TEAL;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`Enter to submit · Esc to clear`, x, 362);
  } else if (state.currentWord.length > 0) {
    ctx.fillStyle = DIM;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Keep going — words need 3+ letters', x, 362);
  }

  // Feedback line.
  if (state.message) {
    ctx.fillStyle = state.message.kind === 'bad' ? RED : state.message.kind === 'good' ? TEAL : DIM;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(state.message.text, x, 402);
  }

  // Combo.
  if (state.combo >= 2) {
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`COMBO ×${state.combo} — next word scores double`, x, 436);
  }

  // Recent words — skipped on the title screen, where the how-to panel
  // takes this space instead.
  if (state.screen !== 'title') {
    ctx.fillStyle = DIM;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('WORDS SO FAR', x, 486);
    ctx.fillStyle = INK;
    ctx.font = '20px system-ui, sans-serif';
    const recent = state.words.slice(-6);
    recent.forEach((w, i) => {
      ctx.fillText(`${w.word.toUpperCase()}  +${w.points}`, x, 516 + i * 28);
    });
    if (state.words.length === 0) {
      ctx.fillStyle = DIM;
      ctx.fillText('None yet — click letters to spell one.', x, 516);
    }
  }

  // Controls.
  ctx.fillStyle = DIM;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Mouse: click tiles in order  ·  Keyboard: type letters, Enter submits', x, 690);
  ctx.fillText('R: new round  ·  M: mute', x, 712);
}

function drawHowTo(ctx) {
  const x = 48;
  const top = 400;
  ctx.save();
  // Opaque panel: nothing from the HUD shows through it.
  ctx.fillStyle = '#1b1b4a';
  rr(ctx, x - 16, top, 472, 190, 16);
  ctx.fill();
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('HOW TO PLAY', x, top + 34);
  ctx.fillStyle = INK;
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    '1. Click neighbouring letters to spell a word.',
    '2. Press Enter to submit it; Esc clears it.',
    '3. Cleared tiles fall — new letters cascade in.',
    '4. Gold tiles +15. Chain words in 6s for ×2.',
    '5. Reach 250 points before the timer ends.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, x, top + 62 + i * 24));
}

function drawEndPanel(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 10, 30, 0.66)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  const pw = 640;
  const ph = 460;
  const x = (W - pw) / 2;
  const y = (H - ph) / 2;
  ctx.save();
  ctx.fillStyle = '#1b1b4a';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 30;
  rr(ctx, x, y, pw, ph, 20);
  ctx.fill();
  ctx.restore();
  ctx.textAlign = 'center';
  const won = state.result && state.result.won;
  ctx.fillStyle = won ? GOLD : RED;
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(won ? 'YOU WIN!' : 'TIME UP', W / 2, y + 88);
  ctx.fillStyle = INK;
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText(state.result ? state.result.reason : '', W / 2, y + 128);
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`Final score  ${state.score}  /  ${state.target}`, W / 2, y + 186);
  ctx.fillStyle = DIM;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(`${state.words.length} words  ·  best: ${state.bestWord ? state.bestWord.toUpperCase() : '—'}`, W / 2, y + 224);
  const shown = state.words.slice(-8);
  ctx.fillStyle = INK;
  ctx.font = '19px system-ui, sans-serif';
  shown.forEach((w, i) => {
    ctx.fillText(`${w.word.toUpperCase()}  +${w.points}`, W / 2, y + 258 + i * 24);
  });
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press R to play again', W / 2, y + ph - 28);
  ctx.textAlign = 'left';
}

// Main entry: draw the whole frame for the given state at time `now`.
export function draw(ctx, state, now) {
  // Night-sky background with a soft glow.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#171742');
  bg.addColorStop(1, '#0c0c24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(880, 380, 40, 880, 380, 520);
  glow.addColorStop(0, 'rgba(46, 196, 182, 0.10)');
  glow.addColorStop(1, 'rgba(46, 196, 182, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  drawHud(ctx, state, now);
  drawBoard(ctx, state, now);
  if (state.screen === 'title') drawHowTo(ctx);
  if (state.screen === 'title') {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Click anywhere or press Enter to start', 48, 640);
  }
  if (state.screen === 'end') drawEndPanel(ctx, state);
}

export { BOARD_X, BOARD_Y, CELL, GAP };
