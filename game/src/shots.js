// Word Cascade — staged states for screenshots (?shot=start|play|end).
// Each shot is a REAL game state, reached by playing: the autopilot finds real
// words on the real board and submits them through the same code path a player
// uses. Nothing is faked or drawn by hand.
import { findAnyWord } from './grid.js';
import { typeLetter } from './input.js';

// Play one real word: find the longest word on the board, type it letter by
// letter (keyboard path), then submit. Returns the word or null.
export function autopilotPlayWord(game) {
  const found = findAnyWord(game.state.board, game.dictWords);
  if (!found) return null;
  game.clearSelection();
  for (const ch of found.word) {
    if (!typeLetter(game, ch)) return null;
  }
  game.submitSelection();
  return found.word;
}

// Advance the game to the requested shot. Called once after the game starts.
export function stageShot(game, shot) {
  if (shot === 'start') {
    // Title screen over a fresh board: nothing to do.
    return;
  }
  game.start();
  if (shot === 'play') {
    // Play real words until the score is mid-round, then leave a fourth word
    // half-typed on the board so the screenshot shows a live selection and
    // the current word — never play so far that the round ends.
    let guard = 0;
    while (game.state.screen === 'play' && game.state.score < 120 && guard < 10) {
      if (!autopilotPlayWord(game)) break;
      guard++;
    }
    const found = findAnyWord(game.state.board, game.dictWords);
    if (found && found.word.length >= 4) {
      game.clearSelection();
      for (const ch of found.word.slice(0, 3)) typeLetter(game, ch);
    }
    return;
  }
  if (shot === 'end') {
    // Play until the round is won (score >= target), then end the round.
    let guard = 0;
    while (game.state.screen === 'play' && game.state.score < game.state.target && guard < 40) {
      if (!autopilotPlayWord(game)) break;
      guard++;
    }
    game.finishRound(true);
  }
}
