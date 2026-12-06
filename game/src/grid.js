// Word Cascade — the board: letters, adjacency, clearing and the cascade refill.
// A board is a 6x6 array of tiles { letter, golden, drop } where `drop` is how many
// rows the tile fell in the last cascade (render animates it back to place).
import { findWordPath } from './words.js';

export const ROWS = 6;
export const COLS = 6;

// Seeded RNG (mulberry32): the same seed always deals the same board.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// English letter frequencies, so the board usually holds real words.
const BAG =
  'eeeeeeeeeeee' + 'aaaaaaaaa' + 'iiiiiiiii' + 'oooooooo' +
  'nnnnnn' + 'rrrrrr' + 'tttttt' + 'llll' + 'ssss' + 'uuuu' +
  'dddd' + 'ggg' + 'bb' + 'cc' + 'mm' + 'pp' + 'ff' + 'hh' +
  'vv' + 'ww' + 'yy' + 'k' + 'j' + 'x' + 'q' + 'z';

export function randomLetter(rng) {
  return BAG[Math.floor(rng() * BAG.length)];
}

export function newBoard(rng) {
  const board = [];
  for (let r = 0; r < ROWS; r++) {
    const row = [];
    for (let c = 0; c < COLS; c++) row.push({ letter: randomLetter(rng), golden: false, drop: 0 });
    board.push(row);
  }
  // Three golden tiles: any word using one scores a bonus.
  let placed = 0;
  while (placed < 3) {
    const r = Math.floor(rng() * ROWS);
    const c = Math.floor(rng() * COLS);
    if (!board[r][c].golden) { board[r][c].golden = true; placed++; }
  }
  return board;
}

export function inBounds(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

// The eight neighbours of a cell, in bounds.
export function neighbours(r, c) {
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      if (inBounds(r + dr, c + dc)) out.push([r + dr, c + dc]);
    }
  }
  return out;
}

// Clear the given cells, let the tiles above fall, and refill the top with new
// letters. Returns how many golden tiles were among the cleared cells.
// Each tile records `drop`: how many rows it fell this cascade, so the renderer
// can animate it sliding down from where it was.
export function clearAndRefill(board, cells, rng) {
  const cleared = new Set(cells.map(([r, c]) => r * COLS + c));
  let goldenCleared = 0;
  for (const [r, c] of cells) if (board[r][c].golden) goldenCleared++;
  for (let c = 0; c < COLS; c++) {
    const kept = [];
    for (let r = ROWS - 1; r >= 0; r--) {
      if (!cleared.has(r * COLS + c)) kept.push({ tile: board[r][c], from: r });
    }
    let r = ROWS - 1;
    for (const { tile, from } of kept) {
      tile.drop = r - from;
      board[r][c] = tile;
      r--;
    }
    // Fill the vacated top cells with fresh letters falling in from above.
    const missing = ROWS - kept.length;
    for (let i = 0; i < missing; i++) {
      const tile = { letter: randomLetter(rng), golden: false, drop: missing - i };
      board[r][c] = tile;
      r--;
    }
  }
  // One fresh golden tile appears among the refill, so the board stays generous.
  let golden = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (board[r][c].golden) golden++;
  if (golden < 4) {
    const empties = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!board[r][c].golden) empties.push([r, c]);
    if (empties.length > 0) {
      const [r, c] = empties[Math.floor(rng() * empties.length)];
      board[r][c].golden = true;
    }
  }
  return goldenCleared;
}

// The word the cells spell, in selection order.
export function wordOf(board, cells) {
  return cells.map(([r, c]) => board[r][c].letter).join('').toLowerCase();
}

// Find any dictionary word on the board (longest first), for the autopilot and
// for keyboard typing. Returns { word, path } or null.
export function findAnyWord(board, dict) {
  const byLength = [...dict].sort((a, b) => b.length - a.length);
  for (const word of byLength) {
    const path = findWordPath(board, word);
    if (path) return { word, path };
  }
  return null;
}
