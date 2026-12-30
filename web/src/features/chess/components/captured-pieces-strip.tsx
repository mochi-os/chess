// Copyright © 2026 Mochisoft OÜ
// SPDX-License-Identifier: AGPL-3.0-only
// This file is part of Mochi, licensed under the GNU AGPL v3 with the
// Mochi Application Interface Exception - see license.txt and license-exception.md.
import { plural } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { type CapturedPieceCount } from '../lib/captured-pieces'
import { type CapturedPieceType } from '../lib/chess-pieces'
import { ChessPieceIcon } from './chess-piece-icon'

interface CapturedPiecesStripProps {
  capturedByColor: 'w' | 'b'
  pieces: CapturedPieceCount[]
}

function useColorName(color: 'w' | 'b'): string {
  const { t } = useLingui()
  return color === 'w' ? t`White` : t`Black`
}

function usePieceLabel() {
  return (type: CapturedPieceType, count: number): string => {
    switch (type) {
      case 'p':
        return plural(count, { one: '# pawn', other: '# pawns' })
      case 'n':
        return plural(count, { one: '# knight', other: '# knights' })
      case 'b':
        return plural(count, { one: '# bishop', other: '# bishops' })
      case 'r':
        return plural(count, { one: '# rook', other: '# rooks' })
      case 'q':
        return plural(count, { one: '# queen', other: '# queens' })
    }
  }
}

function CapturedPieceStack({
  capturedPieceColor,
  pieceType,
  count,
}: {
  capturedPieceColor: 'w' | 'b'
  pieceType: CapturedPieceType
  count: number
}) {
  const overlap = 4
  const width = 14 + Math.max(0, count - 1) * overlap

  return (
    <div className='h-4' style={{ width }}>
      <div className='relative h-full w-full'>
        {Array.from({ length: count }).map((_, index) => (
          <ChessPieceIcon
            key={`${pieceType}-${index}`}
            aria-hidden='true'
            className='absolute top-0 size-3.5'
            color={capturedPieceColor}
            decorative
            style={{
              left: index * overlap,
              zIndex: index + 1,
            }}
            type={pieceType}
          />
        ))}
      </div>
    </div>
  )
}

/**
 * The pieces one side has taken, in a row for the player bar beside the board.
 * Nothing at all while there are none: an empty marker told the player nothing.
 */
export function CapturedPiecesStrip({
  capturedByColor,
  pieces,
}: CapturedPiecesStripProps) {
  const { t } = useLingui()
  const capturedPieceColor = capturedByColor === 'w' ? 'b' : 'w'
  const colorName = useColorName(capturedByColor)
  const getPieceLabel = usePieceLabel()

  if (pieces.length === 0) return null

  const ariaLabel = t`${colorName} captured ${pieces
    .map(({ type, count }) => getPieceLabel(type, count))
    .join(', ')}`

  return (
    <span
      aria-label={ariaLabel}
      className='flex items-center gap-1'
      role='group'
    >
      {pieces.map(({ type, count }) => (
        <CapturedPieceStack
          key={type}
          capturedPieceColor={capturedPieceColor}
          pieceType={type}
          count={count}
        />
      ))}
    </span>
  )
}
