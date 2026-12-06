// Word Cascade — the game: state, rules and the round loop.
// One round: 90 seconds to reach 150 points. Spell a word on the board by
// clicking neighbouring tiles (or typing letters), submit it, and the tiles
// cascade away — the letters above fall and new ones rain in. Gold tiles are
// worth +15; words spelled within 6 seconds of each other chain a x2 combo.
import { WORDS, WORD_SET, isWord, scoreFor } from './words.js';
import { newBoard, mulberry32, neighbours, clearAndRefill, wordOf } from './grid.js';
import { draw, W, H } from './render.js';
import { bindInput } from './input.js';
import { stageShot } from './shots.js';
import * as sfx from './audio.js';

export const ROUND_MS = 90000;
export const TARGET = 250;
export const COMBO_WINDOW_MS = 6000;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dictWords = WORDS;
    const params = new URLSearchParams(location.search);
    this.seed = parseInt(params.get('seed') || '20261206', 10);
    this.shot = params.get('shot') || null;
    this.newRound();
    bindInput(canvas, this);
    this.lastTick = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    if (this.shot) {
      // Let the first frame paint, then stage the screenshot state.
      requestAnimationFrame(() => {
        stageShot(this, this.shot);
        this.state.timeLeftMs = this.shot === 'play' ? 45200 : this.state.timeLeftMs;
        this.render(performance.now());
      });
    }
  }

  newRound() {
    const rng = mulberry32(this.seed + (this.roundsPlayed || 0));
    this.roundsPlayed = (this.roundsPlayed || 0) + 1;
    this.state = {
      screen: 'title',
      board: newBoard(rng),
      selection: [],
      hover: null,
      currentWord: '',
      score: 0,
      target: TARGET,
      timeLeftMs: ROUND_MS,
      roundMs: ROUND_MS,
      words: [],
      message: null,
      combo: 0,
      comboDeadlineMs: 0,
      result: null,
      cascadeAt: 0,
      muted: sfx.isMuted(),
      seed: this.seed,
      bestWord: '',
      startedAt: 0,
    };
    this.rng = rng;
    this.lastWordAt = 0;
  }

  start() {
    if (this.state.screen !== 'title') return;
    this.state.screen = 'play';
    this.state.startedAt = performance.now();
    this.state.message = { text: 'Spell a word — click letters or type', kind: 'info', at: performance.now() };
    sfx.unlockAudio();
  }

  // --- selection -----------------------------------------------------------
  setSelection(path) {
    this.state.selection = path;
    this.state.currentWord = wordOf(this.state.board, path);
    sfx.clickTile(path.length);
  }

  addToSelection(cell) {
    const sel = this.state.selection;
    if (sel.length === 0) {
      this.setSelection([cell]);
      return;
    }
    const [lr, lc] = sel[sel.length - 1];
    const adjacent = neighbours(lr, lc).some(([r, c]) => r === cell[0] && c === cell[1]);
    if (!adjacent) {
      this.flashInvalid(this.state.currentWord);
      return;
    }
    this.setSelection([...sel, cell]);
  }

  backtrack() {
    const sel = this.state.selection;
    if (sel.length === 0) return;
    this.setSelection(sel.slice(0, -1));
  }

  backtrackTo(idx) {
    this.setSelection(this.state.selection.slice(0, idx + 1));
  }

  clearSelection() {
    this.state.selection = [];
    this.state.currentWord = '';
  }

  flashInvalid(word) {
    this.state.message = { text: `"${word.toUpperCase()}" is not a word — try another path`, kind: 'bad', at: performance.now() };
    sfx.invalidWord();
  }

  // --- scoring -------------------------------------------------------------
  submitSelection() {
    const st = this.state;
    if (st.screen !== 'play') return;
    const word = st.currentWord;
    if (word.length < 3) {
      st.message = { text: 'Words need at least 3 letters', kind: 'bad', at: performance.now() };
      sfx.invalidWord();
      return;
    }
    if (!isWord(word)) {
      this.flashInvalid(word);
      this.clearSelection();
      return;
    }
    const golden = st.selection.filter(([r, c]) => st.board[r][c].golden).length;
    let points = scoreFor(word, golden);
    // Combo: a word within 6 seconds of the last one scores double.
    const now = performance.now();
    if (now - this.lastWordAt <= COMBO_WINDOW_MS && this.lastWordAt > 0) {
      this.state.combo += 1;
      points *= 2;
    } else {
      this.state.combo = 1;
    }
    this.lastWordAt = now;
    this.state.comboDeadlineMs = now + COMBO_WINDOW_MS;
    const cleared = [...st.selection];
    const goldenCleared = clearAndRefill(st.board, cleared, this.rng);
    st.cascadeAt = now;
    st.score += points;
    st.words.push({ word, points, golden: goldenCleared });
    if (!st.bestWord || word.length > st.bestWord.length) st.bestWord = word;
    st.message = {
      text: `${word.toUpperCase()}  +${points}${goldenCleared ? `  (gold ×${goldenCleared})` : ''}${this.state.combo >= 2 ? `  COMBO ×${this.state.combo}` : ''}`,
      kind: 'good',
      at: now,
    };
    sfx.clearWord(word.length);
    sfx.cascadeBlips(cleared.length);
    this.clearSelection();
    if (st.score >= st.target) this.finishRound(true);
  }

  finishRound(won) {
    const st = this.state;
    if (st.screen !== 'play') return;
    st.screen = 'end';
    st.result = {
      won,
      reason: won
        ? `You reached ${st.target} points with ${Math.ceil(st.timeLeftMs / 1000)}s to spare.`
        : `The timer ran out at ${st.score} of ${st.target} points.`,
    };
    if (won) sfx.winJingle();
    else sfx.loseJingle();
  }

  toggleMute() {
    sfx.setMuted(!sfx.isMuted());
    this.state.muted = sfx.isMuted();
    this.state.message = { text: this.state.muted ? 'Sound off (M to turn back on)' : 'Sound on', kind: 'info', at: performance.now() };
  }

  unlockAudio() {
    sfx.unlockAudio();
  }

  // --- loop ------------------------------------------------------------------
  loop(now) {
    const dt = now - this.lastTick;
    this.lastTick = now;
    const st = this.state;
    if (st.screen === 'play') {
      st.timeLeftMs -= dt;
      if (st.timeLeftMs <= 0) {
        st.timeLeftMs = 0;
        this.finishRound(false);
      }
      // Tick sound in the last 10 seconds, once per second.
      const sec = Math.ceil(st.timeLeftMs / 1000);
      if (st.timeLeftMs <= 10000 && sec !== this.lastTickSec) {
        this.lastTickSec = sec;
        sfx.tick();
      }
      // Combo expires.
      if (st.combo > 0 && now > st.comboDeadlineMs) st.combo = 0;
    }
    this.render(now);
    requestAnimationFrame(this.loop);
  }

  render(now) {
    draw(this.ctx, this.state, now);
  }
}

// Debug handle: the CDP playthrough and the screenshot staging use it.
window.WORDCASCADE = {
  game: null,
  start(canvas) {
    const game = new Game(canvas);
    window.WORDCASCADE.game = game;
    return game;
  },
};

const canvas = document.getElementById('game');
window.WORDCASCADE.start(canvas);
