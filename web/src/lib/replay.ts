// Copyright © 2026 Mochisoft OÜ
// SPDX-License-Identifier: AGPL-3.0-only
// This file is part of Mochi, licensed under the GNU AGPL v3 with the
// Mochi Application Interface Exception - see license.txt and license-exception.md.
import { Chess } from 'chess.js'
import { resume } from '@/lib/pgn'

export interface ReplayPosition {
  fen: string
  /** The record up to here, so the captured pieces follow the position. */
  pgn: string
  lastMove: { from: string; to: string } | null
}

/**
 * Every position of a game, the start first, for stepping through it once it
 * has ended. Built on resume(), so a record that does not replay to the stored
 * position gives no replay at all rather than some other game's moves.
 */
export function replayPositions(fen: string, pgn: string): ReplayPosition[] {
  let moves
  try {
    moves = resume(fen, pgn).history({ verbose: true })
  } catch {
    // A corrupt FEN. The view already shows its own fallback for that.
    return []
  }
  if (moves.length === 0) return []

  const start = moves[0].before
  const board = new Chess(start)
  const positions: ReplayPosition[] = [{ fen: start, pgn: '', lastMove: null }]
  for (const move of moves) {
    board.move(move.san)
    positions.push({
      fen: move.after,
      pgn: board.pgn(),
      lastMove: { from: move.from, to: move.to },
    })
  }
  return positions
}
