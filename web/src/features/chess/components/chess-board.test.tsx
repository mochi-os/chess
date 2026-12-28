// @vitest-environment jsdom
// Copyright © 2026 Mochisoft OÜ
// SPDX-License-Identifier: AGPL-3.0-only
// This file is part of Mochi, licensed under the GNU AGPL v3 with the
// Mochi Application Interface Exception - see license.txt and license-exception.md.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { i18n } from '@lingui/core'
import { I18nProvider } from '@lingui/react'
import { useGameReplay } from '@mochi/web'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ChessBoard } from './chess-board'

const MOVES = 10
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

let root: Root
let host: HTMLElement
let index = -1

// The board beside a replay of ten moves, as the game view holds them.
function View({ status }: { status: string }) {
  const replay = useGameReplay(status === 'active' ? 0 : MOVES + 1)
  index = replay.index
  return (
    <ChessBoard
      fen={START}
      myColor='w'
      isMyTurn={status === 'active'}
      gameStatus={status}
      onMove={() => {}}
    />
  )
}

function show(status: string): Element {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() =>
    root.render(
      <I18nProvider i18n={i18n}>
        <View status={status} />
      </I18nProvider>
    )
  )
  return host.querySelector('[role=application], [role=group]')!
}

function press(target: Element, key: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
  })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

// No catalogue is loaded, so every message reads as its English source.
beforeAll(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  i18n.load('en', {})
  i18n.activate('en')
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('ChessBoard keys', () => {
  it.each(['checkmate', 'stalemate', 'draw', 'resigned'])(
    'leaves the arrows to the replay once the game is %s',
    (status) => {
      const board = show(status)
      expect(board.hasAttribute('tabindex')).toBe(false)
      press(board, 'ArrowLeft')
      expect(index).toBe(MOVES - 1)
      press(board, 'ArrowRight')
      expect(index).toBe(MOVES)
    }
  )

  it('takes the arrows while the game is on', () => {
    const board = show('active')
    expect(board.getAttribute('tabindex')).toBe('0')
    expect(press(board, 'ArrowLeft').defaultPrevented).toBe(true)
  })
})
