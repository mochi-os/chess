// Copyright © 2026 Mochisoft OÜ
// SPDX-License-Identifier: AGPL-3.0-only
// This file is part of Mochi, licensed under the GNU AGPL v3 with the
// Mochi Application Interface Exception - see license.txt and license-exception.md.
import { Chess } from 'chess.js'
import { describe, it, expect } from 'vitest'
import { gameRecord } from './record'
import { replayPositions } from './replay'

const LINES = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']

function played(...moves: string[]) {
  const c = new Chess()
  for (const m of moves) c.move(m)
  return { fen: c.fen(), pgn: c.pgn() }
}

// What the web used to store: the last [kept] moves, from the position they
// were made in.
function cutShort(moves: string[], kept: number) {
  const c = new Chess(played(...moves.slice(0, -kept)).fen)
  for (const m of moves.slice(-kept)) c.move(m)
  return { fen: c.fen(), pgn: c.pgn() }
}

describe('gameRecord', () => {
  it('reads a whole record without the activity', () => {
    const { fen, pgn } = played(...LINES)
    expect(gameRecord(fen, pgn, [])).toEqual({
      pgn,
      moves: LINES,
      replayable: true,
    })
  })

  it('keeps a whole record while the activity is a move behind', () => {
    const { fen, pgn } = played(...LINES)
    expect(gameRecord(fen, pgn, LINES.slice(0, -1)).moves).toEqual(LINES)
  })

  it.each([1, 3])(
    'rebuilds a record that kept only its last %i moves',
    (kept) => {
      const { fen, pgn } = cutShort(LINES, kept)
      expect(gameRecord(fen, pgn, []).moves).toHaveLength(kept)

      const record = gameRecord(fen, pgn, LINES)
      expect(record.moves).toEqual(LINES)
      expect(record.replayable).toBe(true)
      expect(replayPositions(fen, record.pgn)).toHaveLength(LINES.length + 1)
    }
  )

  it('rebuilds a record that is missing altogether', () => {
    const { fen } = played(...LINES)
    expect(gameRecord(fen, '', LINES)).toEqual({
      pgn: played(...LINES).pgn,
      moves: LINES,
      replayable: true,
    })
  })

  it('lists lines that do not reach the position, without a replay', () => {
    const { fen, pgn } = cutShort(LINES, 1)
    for (const lines of [
      ['e4', '?', 'Nf3', 'Nc6', 'Bb5'],
      LINES.slice(0, -1),
    ]) {
      const record = gameRecord(fen, pgn, lines)
      expect(record.moves).toEqual(lines)
      expect(record.replayable).toBe(false)
    }
  })

  it('has no moves before the first one', () => {
    const { fen } = played()
    expect(gameRecord(fen, '', []).moves).toEqual([])
  })

  it('survives a position that does not load', () => {
    expect(gameRecord('', '', []).moves).toEqual([])
    expect(gameRecord('not a position', '', LINES).moves).toEqual(LINES)
  })
})
