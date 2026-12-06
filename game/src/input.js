// Word Cascade — input: mouse clicks on the board and keyboard typing.
// Both routes build the same selection (a path of adjacent tiles) and call the
// same submit / clear actions the game state owns.
import { BOARD_X, BOARD_Y, CELL, GAP } from './render.js';
import { ROWS, COLS, neighbours } from './grid.js';
import { findWordPath } from './words.js';

// Which board cell sits under a canvas point, or null.
export function cellAt(px, py) {
  const c = Math.floor((px - BOARD_X) / (CELL + GAP));
  const r = Math.floor((py - BOARD_Y) / (CELL + GAP));
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
  const lx = px - (BOARD_X + c * (CELL + GAP));
  const ly = py - (BOARD_Y + r * (CELL + GAP));
  if (lx > CELL || ly > CELL) return null;
  return [r, c];
}

function sameCell(a, b) {
  return a && b && a[0] === b[0] && a[1] === b[1];
}

// Wire up a canvas to a game object. The game exposes:
//   start(), submitSelection(), clearSelection(), addToSelection(cell),
//   backtrackTo(cell), newRound(), toggleMute(), isPlaying()
export function bindInput(canvas, game) {
  canvas.addEventListener('pointerdown', (e) => {
    game.unlockAudio();
    if (game.state.screen === 'title') { game.start(); return; }
    if (game.state.screen === 'end') return;
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (canvas.width / rect.width);
    const py = (e.clientY - rect.top) * (canvas.height / rect.height);
    const cell = cellAt(px, py);
    if (!cell) return;
    const sel = game.state.selection;
    // Clicking the last tile again removes it (backtrack one step).
    if (sel.length > 0 && sameCell(sel[sel.length - 1], cell)) {
      game.backtrack();
      return;
    }
    // Clicking an earlier tile in the path truncates the path to it.
    const idx = sel.findIndex(([r, c]) => r === cell[0] && c === cell[1]);
    if (idx >= 0) {
      game.backtrackTo(idx);
      return;
    }
    game.addToSelection(cell);
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (canvas.width / rect.width);
    const py = (e.clientY - rect.top) * (canvas.height / rect.height);
    game.state.hover = cellAt(px, py);
  });
  canvas.addEventListener('pointerleave', () => { game.state.hover = null; });

  window.addEventListener('keydown', (e) => {
    game.unlockAudio();
    if (e.key === 'm' || e.key === 'M') { game.toggleMute(); return; }
    if (e.key === 'r' || e.key === 'R') { game.newRound(); return; }
    if (game.state.screen === 'title') {
      if (e.key === 'Enter' || e.key === ' ') game.start();
      return;
    }
    if (game.state.screen === 'end') return;
    if (e.key === 'Enter') { game.submitSelection(); return; }
    if (e.key === 'Escape' || e.key === 'Backspace') {
      if (e.key === 'Escape') game.clearSelection();
      else game.backtrack();
      return;
    }
    // Typing a letter: find a path for the word so far plus this letter.
    // If it fits on the board, extend the selection; otherwise shake it off.
    if (/^[a-zA-Z]$/.test(e.key)) {
      const letter = e.key.toLowerCase();
      const word = game.state.currentWord + letter;
      const path = findWordPath(game.state.board, word);
      if (path) game.setSelection(path);
      else game.flashInvalid(word);
    }
  });
}

// Keyboard-only helper used by the autopilot: extend the current word by one
// letter through the same path search the key handler uses.
export function typeLetter(game, letter) {
  const word = game.state.currentWord + letter.toLowerCase();
  const path = findWordPath(game.state.board, word);
  if (path) { game.setSelection(path); return true; }
  return false;
}
