// Copyright © 2026 Mochisoft OÜ
// SPDX-License-Identifier: AGPL-3.0-only
// This file is part of Mochi, licensed under the GNU AGPL v3 with the
// Mochi Application Interface Exception - see license.txt and license-exception.md.
import { Chess } from 'chess.js'
import { describe, it, expect } from 'vitest'
import { replayPositions } from './replay'

const START = new Chess().fen()

function played(...moves: string[]) {
  const c = new Chess()
  for (const m of moves) c.move(m)
  return { fen: c.fen(), pgn: c.pgn() }
}

describe('replayPositions', () => {
  it('gives the start and the position after every move', () => {
    const { fen, pgn } = played('e4', 'e5', 'Nf3')
    const positions = replayPositions(fen, pgn)

    expect(positions).toHaveLength(4)
    expect(positions[0]).toEqual({ fen: START, pgn: '', lastMove: null })
    expect(positions[3].fen).toBe(fen)
    expect(positions[1].lastMove).toEqual({ from: 'e2', to: 'e4' })
    expect(positions[3].lastMove).toEqual({ from: 'g1', to: 'f3' })
  })

  it('carries the record so far, which replays to its own position', () => {
    const { fen, pgn } = played('d4', 'd5', 'c4', 'dxc4')
    for (const position of replayPositions(fen, pgn).slice(1)) {
      const c = new Chess()
      c.loadPgn(position.pgn)
      expect(c.fen()).toBe(position.fen)
    }
  })

  it('offers nothing for a record of some other game', () => {
    const { fen } = played('e4', 'e5')
    const { pgn } = played('d4', 'd5')
    expect(replayPositions(fen, pgn)).toEqual([])
  })

  it('offers nothing without moves or with a corrupt position', () => {
    expect(replayPositions(START, '')).toEqual([])
    expect(replayPositions('not a fen', '1. e4')).toEqual([])
  })
})
