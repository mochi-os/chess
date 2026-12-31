// Copyright © 2026 Mochisoft OÜ
// SPDX-License-Identifier: AGPL-3.0-only
// This file is part of Mochi, licensed under the GNU AGPL v3 with the
// Mochi Application Interface Exception - see license.txt and license-exception.md.
import { useMemo } from 'react'
import { useSearch } from '@tanstack/react-router'
import { useLingui } from '@lingui/react/macro'
import { GameStatsPage, summariseResults, useAuthStore } from '@mochi/web'
import { useGameResultsQuery } from '@/hooks/useGames'

export function ChessStats() {
  const { t } = useLingui()
  const resultsQuery = useGameResultsQuery()
  const { identity: me } = useAuthStore()
  const { opponent } = useSearch({ from: '/_authenticated/stats' })

  const stats = useMemo(
    () => summariseResults(resultsQuery.data ?? [], me ?? ''),
    [resultsQuery.data, me]
  )

  return (
    <GameStatsPage
      title={t`Statistics`}
      stats={stats}
      opponentId={opponent}
      isLoading={resultsQuery.isLoading || !me}
      error={resultsQuery.error}
      onRetry={resultsQuery.refetch}
      labels={{
        played: t({ message: 'Played', context: 'game' }),
        won: t({ message: 'Won', context: 'game' }),
        lost: t({ message: 'Lost', context: 'game' }),
        drawn: t({ message: 'Drawn', context: 'game' }),
        opponent: t`Opponent`,
        date: t`Date`,
        result: t`Result`,
        back: t`Statistics`,
        empty: t`No completed games`,
      }}
    />
  )
}
