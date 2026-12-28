// Copyright © 2026 Mochisoft OÜ
// SPDX-License-Identifier: AGPL-3.0-only
// This file is part of Mochi, licensed under the GNU AGPL v3 with the
// Mochi Application Interface Exception - see license.txt and license-exception.md.
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { resume } from '@/lib/pgn'

export interface GameRecord {
  /** The game's score, as whole as it can be made. */
  pgn: string
  /** Every move in order, in SAN. */
  moves: string[]
  /** Whether `pgn` holds the same moves as `moves`, so they can be replayed. */
  replayable: boolean
}

/**
 * A game's moves, from its record or, where that is cut short, its activity.
 *
 * Until August 2026 each move made on the web replaced the stored PGN with
 * just itself, so a game from before then has a record that starts part way
 * through, or none. Every move also left a line in the activity, with its SAN:
 * [lines], in order, or empty while they are not all loaded. Played from the
 * start they give the score back, trusted only when they reach the stored
 * position. Lines that do not are still what was played, so they are listed,
 * without a replay.
 */
export function gameRecord(
  fen: string,
  pgn: string,
  lines: string[]
): GameRecord {
  const stored = history(fen, pgn)
  if (lines.length === 0 || fromStart(fen, pgn)) {
    return { pgn, moves: stored, replayable: true }
  }
  const rebuilt = scoreOf(lines)
  if (rebuilt && fromStart(fen, rebuilt)) {
    return { pgn: rebuilt, moves: history(fen, rebuilt), replayable: true }
  }
  return { pgn, moves: lines, replayable: false }
}

function history(fen: string, pgn: string): string[] {
  try {
    return resume(fen, pgn).history()
  } catch {
    // A corrupt FEN. The view already renders its own fallback for that.
    return []
  }
}

// Whether the record runs from the starting position to this one.
function fromStart(fen: string, pgn: string): boolean {
  try {
    const game = resume(fen, pgn)
    const [first] = game.history({ verbose: true })
    return (first?.before ?? game.fen()) === DEFAULT_POSITION
  } catch {
    return false
  }
}

function scoreOf(lines: string[]): string | null {
  try {
    const game = new Chess()
    for (const san of lines) game.move(san)
    return game.pgn()
  } catch {
    // A line this position does not allow, such as one stored without its SAN.
    return null
  }
}
