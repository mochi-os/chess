// Copyright © 2026 Mochisoft OÜ
// SPDX-License-Identifier: AGPL-3.0-only
// This file is part of Mochi, licensed under the GNU AGPL v3 with the
// Mochi Application Interface Exception - see license.txt and license-exception.md.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { plural } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import {
  useAuthStore,
  usePageTitle,
  Main,
  GeneralError,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  GameBoardArea,
  GameBoardFrame,
  GameMoveList,
  GamePlayerBar,
  GameStatusPanel,
  IconButton,
  getErrorMessage,
  toast,
  Skeleton,
  GameChatPanels,
  GameResignDialog,
  GameDeleteDialog,
  GamePlaceholderPage,
  GameReplayControls,
  useGameChatMessages,
  useGameReplay,
  useLoadAllPages,
  useNow,
  formatTimeUsed,
  endedBetweenMoves,
  timeUsed,
  getAppPath,
  openGame,
  tryPath,
} from '@mochi/web'
import { Chess } from 'chess.js'
import {
  Trash2,
  Flag,
  Handshake,
  RotateCcw,
  MessageCircle,
  MoreHorizontal,
  Timer,
} from 'lucide-react'
import endpoints from '@/api/endpoints'
import { lastMove as lastMoveOf, resume } from '@/lib/pgn'
import { gameRecord } from '@/lib/record'
import { replayPositions } from '@/lib/replay'
import { useSidebarContext } from '@/context/sidebar-context'
import { setLastGame } from '@/hooks/useGameStorage'
import { useGameWebsocket } from '@/hooks/useGameWebsocket'
import {
  useInfiniteMessagesQuery,
  useGamesQuery,
  useSendMessageMutation,
  useGameDetailQuery,
  useMoveMutation,
  useResignMutation,
  useDeleteGameMutation,
  useCreateGameMutation,
  useDrawOfferMutation,
  useDrawAcceptMutation,
  useDrawDeclineMutation,
} from '@/hooks/useGames'
import { CapturedPiecesStrip } from './components/captured-pieces-strip'
import { ChatMessageList } from './components/chat-message-list'
import { ChessBoard } from './components/chess-board'
import { DrawOfferBanner } from './components/draw-offer-banner'
import { GameEmptyState } from './components/game-empty-state'
import { getCapturedPiecesSummary, materialLead } from './lib/captured-pieces'

export function ChessGame() {
  const { t } = useLingui()
  usePageTitle(t`Chess`)

  const navigate = useNavigate()
  const { openNewGameDialog, setWebsocketStatus } = useSidebarContext()
  const [newMessage, setNewMessage] = useState('')
  const [showResignDialog, setShowResignDialog] = useState(false)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [showMobileChat, setShowMobileChat] = useState(false)
  const {
    identity: currentUserIdentity,
    name: myName,
    initialize: initializeAuth,
  } = useAuthStore()

  useEffect(() => {
    initializeAuth()
  }, [initializeAuth])

  const params = useParams({ strict: false }) as { gameId?: string }
  const selectedGameId = params?.gameId

  useEffect(() => {
    if (selectedGameId) {
      setLastGame(selectedGameId)
    }
  }, [selectedGameId])

  // Games list
  const gamesQuery = useGamesQuery()
  const games = useMemo(
    () => gamesQuery.data?.games ?? [],
    [gamesQuery.data?.games]
  )

  // Game detail
  const {
    data: gameDetail,
    isLoading: isLoadingDetail,
    error: gameDetailError,
    refetch: refetchGameDetail,
  } = useGameDetailQuery(selectedGameId)

  const game = gameDetail?.game
  const myIdentity = gameDetail?.identity ?? currentUserIdentity

  // From the detail row while the list catches up, as after creating a game.
  const listBehind = gamesQuery.isFetching || gamesQuery.isError
  const selectedGame = useMemo(
    () => openGame(games, selectedGameId, game, gameDetailError, listBehind),
    [games, selectedGameId, game, gameDetailError, listBehind]
  )

  // Chess state from game detail FEN
  const chess = useMemo(() => {
    if (!game?.fen) return null
    // A stored FEN can predate the server's six-field validation, or come
    // from a pre-fix peer; chess.js load() throws on one, and a throw here
    // crash-looped the whole view. A null chess renders the corrupt-position
    // state instead, leaving resign and delete reachable.
    try {
      const c = new Chess()
      c.load(game.fen)
      return c
    } catch {
      return null
    }
  }, [game?.fen])

  // Messages, by the game the address names: they need nothing from the list
  // or the detail, and the server refuses a game the caller cannot see.
  const messagesQuery = useInfiniteMessagesQuery(selectedGameId, {
    enabled: !gameDetailError,
  })
  const chatMessages = useGameChatMessages(messagesQuery.data?.pages)

  // The clocks and the record need every page of the activity.
  const activityComplete = useLoadAllPages(messagesQuery, Boolean(game))

  // Every move, live games included, for the move list, and the record the
  // rest of the view reads. The replay below is only built once the game has
  // ended.
  const record = useMemo(
    () =>
      gameRecord(
        game?.fen ?? '',
        game?.pgn ?? '',
        activityComplete
          ? chatMessages.filter((m) => m.type === 'move').map((m) => m.body)
          : []
      ),
    [game?.fen, game?.pgn, activityComplete, chatMessages]
  )
  const moveList = record.moves

  // From the record, so it marks the opponent's move as well as ours and
  // follows the game that is open.
  const lastMove = useMemo(
    () => (game?.fen ? lastMoveOf(game.fen, record.pgn) : null),
    [game?.fen, record.pgn]
  )

  // Only an ended game steps back: on a live one an earlier position would
  // look playable and is not.
  const positions = useMemo(
    () =>
      game?.fen && game.status !== 'active' && record.replayable
        ? replayPositions(game.fen, record.pgn)
        : [],
    [game?.fen, game?.status, record]
  )
  const replay = useGameReplay(positions.length)
  const shown = replay.atEnd ? null : positions[replay.index]

  const myColor =
    game && myIdentity ? (game.white === myIdentity ? 'w' : 'b') : 'w'
  const isMyTurn = chess ? chess.turn() === myColor : false
  const isCheck = chess ? chess.isCheck() : false

  // The position on the board, which during a replay is an earlier one.
  const shownFen = shown?.fen ?? game?.fen ?? ''
  const shownPgn = shown?.pgn ?? record.pgn
  const captured = useMemo(
    () => (shownFen ? getCapturedPiecesSummary(shownFen, shownPgn) : null),
    [shownFen, shownPgn]
  )
  const lead = useMemo(
    () => (shownFen ? materialLead(shownFen) : 0),
    [shownFen]
  )

  // Time used comes from when each move was made, so it waits for every page
  // of the activity. Shown before then it would undercount.
  const opponentId = game
    ? game.identity === myIdentity
      ? game.opponent
      : game.identity
    : ''
  const live = game?.status === 'active'
  const now = useNow(live)
  const used = useMemo(() => {
    if (!game || !activityComplete) return null
    const stamps = chatMessages
      .filter((m) => m.type === 'move')
      .map((m) => ({ member: m.member, created: m.created }))
    const until = live ? now : endedBetweenMoves(game, chatMessages)
    return timeUsed(
      stamps,
      game.created,
      until !== null && chess
        ? { toMove: chess.turn() === myColor ? myIdentity : opponentId, until }
        : undefined
    )
  }, [
    game,
    activityComplete,
    chatMessages,
    live,
    chess,
    myColor,
    myIdentity,
    opponentId,
    now,
  ])

  // Send message
  const sendMessageMutation = useSendMessageMutation({
    onSuccess: () => {
      setNewMessage('')
    },
  })

  // Move
  const moveMutation = useMoveMutation({
    onError: (error) => {
      toast.error(getErrorMessage(error, t`Failed to make move`))
    },
  })

  // Resign
  const resignMutation = useResignMutation({
    onSuccess: () => {
      setShowResignDialog(false)
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, t`Failed to resign`))
    },
  })

  // Draw
  const drawOfferMutation = useDrawOfferMutation({
    onError: (error) => {
      toast.error(getErrorMessage(error, t`Failed to offer draw`))
    },
  })
  const drawAcceptMutation = useDrawAcceptMutation({
    onError: (error) => {
      toast.error(getErrorMessage(error, t`Failed to accept draw`))
    },
  })
  const drawDeclineMutation = useDrawDeclineMutation({
    onError: (error) => {
      toast.error(getErrorMessage(error, t`Failed to decline draw`))
    },
  })

  // Rematch
  const rematchMutation = useCreateGameMutation({
    onSuccess: (data) => {
      void navigate({ to: '/$gameId', params: { gameId: data.id } })
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, t`Failed to create rematch`))
    },
  })

  // Delete
  const deleteGameMutation = useDeleteGameMutation({
    onSuccess: () => {
      setShowDeleteDialog(false)
      toast.success(t`Game deleted`)
      void navigate({ to: '/' })
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, t`Failed to delete game`))
    },
  })

  // WebSocket
  const { status, retries } = useGameWebsocket(
    selectedGame?.id,
    // From the detail row: the list never carries key, so passing
    // selectedGame?.key was always undefined and made the websocket manager
    // refetch /view just to learn it.
    game?.key
  )
  useEffect(() => {
    setWebsocketStatus(status, retries)
  }, [status, retries, setWebsocketStatus])

  const handleMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (!game || !selectedGame) return

      // chess.js v1 throws on a corrupt FEN or an illegal move rather than
      // returning null. resume() replays the stored PGN so c.pgn() below
      // EXTENDS the game score; loading the FEN alone starts an empty history
      // and every move would replace the record with just itself.
      let c: Chess
      let move: ReturnType<Chess['move']>
      try {
        c = resume(game.fen, game.pgn)
        move = c.move({ from, to, promotion })
      } catch {
        return
      }

      let moveStatus = ''
      let winner = ''
      if (c.isCheckmate()) {
        // Only claim the win when the identity actually resolved - an empty one
        // records checkmate with a NULL winner, which the status line then reads
        // as the loser having won.
        if (!myIdentity) return
        moveStatus = 'checkmate'
        winner = myIdentity
      } else if (c.isStalemate()) {
        moveStatus = 'stalemate'
      } else if (c.isDraw()) {
        moveStatus = 'draw'
      }

      moveMutation.mutate({
        gameId: selectedGame.id,
        from,
        to,
        promotion,
        fen: c.fen(),
        pgn: c.pgn(),
        san: move.san,
        status: moveStatus || undefined,
        winner: winner || undefined,
      })
    },
    [game, selectedGame, myIdentity, moveMutation]
  )

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedGame) return
    const body = newMessage.trim()
    if (!body) return
    sendMessageMutation.mutate({ gameId: selectedGame.id, body })
  }

  const handleResign = () => {
    if (!selectedGame) return
    resignMutation.mutate({ gameId: selectedGame.id })
  }

  const handleDelete = () => {
    if (!selectedGame) return
    deleteGameMutation.mutate({ gameId: selectedGame.id })
  }

  const handleDrawOffer = () => {
    if (!selectedGame) return
    drawOfferMutation.mutate({ gameId: selectedGame.id })
  }

  const handleDrawAccept = () => {
    if (!selectedGame) return
    drawAcceptMutation.mutate({ gameId: selectedGame.id })
  }

  const handleDrawDecline = () => {
    if (!selectedGame) return
    drawDeclineMutation.mutate({ gameId: selectedGame.id })
  }

  const handleRematch = () => {
    if (!game || !myIdentity) return
    const opponentId =
      game.identity === myIdentity ? game.opponent : game.identity
    rematchMutation.mutate(opponentId)
  }

  // Loading / empty
  if (
    selectedGameId &&
    (gamesQuery.isLoading || (!selectedGame && isLoadingDetail))
  ) {
    return (
      <GamePlaceholderPage title={t`Chess`} mainClassName='p-4'>
        <Skeleton className='h-8 w-48' />
        <Skeleton className='aspect-square w-full max-w-[560px]' />
      </GamePlaceholderPage>
    )
  }

  if (!selectedGame) {
    return (
      <GamePlaceholderPage title={t`Chess`}>
        {gamesQuery.error ? (
          <GeneralError
            error={gamesQuery.error}
            minimal
            mode='inline'
            reset={gamesQuery.refetch}
          />
        ) : (
          <GameEmptyState
            onNewGame={openNewGameDialog}
            hasExistingGames={games.length > 0}
          />
        )}
      </GamePlaceholderPage>
    )
  }

  const opponentName = game
    ? game.identity === myIdentity
      ? game.opponent_name
      : game.identity_name
    : ''

  // Inline rather than a helper taking `t`: the Lingui macro only rewrites
  // templates tagged with the identifier destructured from useLingui(), so a
  // `t` passed as a parameter is a different binding and none of these is
  // extracted or rendered.
  const headline = !game
    ? ''
    : game.status === 'checkmate'
      ? game.winner === myIdentity
        ? t`Checkmate — you win!`
        : t`Checkmate — ${opponentName} wins`
      : game.status === 'stalemate'
        ? t`Stalemate — draw`
        : game.status === 'draw'
          ? t`Draw`
          : game.status === 'resigned'
            ? game.winner === myIdentity
              ? t`${opponentName} resigned — you win!`
              : t`You resigned — ${opponentName} wins`
            : // Whose move it is comes from the parsed position. With no
              // position there is no turn to state, and asserting one names
              // the wrong player half the time.
              chess === null
              ? t`Game state unavailable`
              : isCheck
                ? isMyTurn
                  ? t`Check — your move`
                  : t`Check — ${opponentName}'s move`
                : isMyTurn
                  ? t`Your move`
                  : t`${opponentName}'s move`

  const opponentFingerprint = game
    ? game.identity === myIdentity
      ? game.opponent
      : game.identity
    : ''
  // The opponent's avatar and style come through this app's own game-bound
  // player-asset route, never a cross-app fetch from the people app. The
  // opponent's id comes from their server, so it goes in through path, and an
  // address it would take out of its segment is left out.
  const opponentAssetUrl = (asset: 'avatar' | 'style') =>
    opponentFingerprint && selectedGameId
      ? (tryPath(
          () =>
            getAppPath() +
            endpoints.game.asset(selectedGameId, opponentFingerprint, asset)
        ) ?? null)
      : null

  // An asset of one of the two players, through this app's own game-bound
  // route (see opponentAssetUrl).
  const playerAssetUrl = (player: string, asset: 'avatar' | 'style') =>
    player && selectedGameId
      ? (tryPath(
          () =>
            getAppPath() + endpoints.game.asset(selectedGameId, player, asset)
        ) ?? null)
      : null

  const opponentColor = myColor === 'w' ? 'b' : 'w'
  const colorName = (color: 'w' | 'b') => (color === 'w' ? t`White` : t`Black`)
  const clockOf = (player: string, running: boolean) =>
    used
      ? {
          value: formatTimeUsed(used[player] ?? 0),
          label: t`Time used`,
          running,
        }
      : null
  // The lead is shown on the side that has it, as "+3".
  const leadOf = (color: 'w' | 'b') => {
    const mine = color === 'w' ? lead : -lead
    return mine > 0 ? `+${mine}` : null
  }

  const topRow = game ? (
    <GamePlayerBar
      name={opponentName}
      avatarName={opponentName}
      avatarUrl={opponentAssetUrl('avatar')}
      avatarStyleUrl={opponentAssetUrl('style')}
      color={opponentColor === 'w' ? 'white' : 'black'}
      colorLabel={colorName(opponentColor)}
      captures={
        captured ? (
          <CapturedPiecesStrip
            capturedByColor={opponentColor}
            pieces={
              opponentColor === 'w'
                ? captured.capturedByWhite
                : captured.capturedByBlack
            }
          />
        ) : null
      }
      score={leadOf(opponentColor)}
      clock={clockOf(opponentId, live && !isMyTurn)}
      actions={
        <IconButton
          variant='ghost'
          className='lg:hidden'
          onClick={() => setShowMobileChat(true)}
          label={t`Open chat panel`}
        >
          <MessageCircle className='size-4' />
        </IconButton>
      }
    />
  ) : null

  const bottomRow = game ? (
    <GamePlayerBar
      name={t`You`}
      avatarName={myName}
      avatarUrl={playerAssetUrl(myIdentity, 'avatar')}
      avatarStyleUrl={playerAssetUrl(myIdentity, 'style')}
      color={myColor === 'w' ? 'white' : 'black'}
      colorLabel={colorName(myColor)}
      captures={
        captured ? (
          <CapturedPiecesStrip
            capturedByColor={myColor}
            pieces={
              myColor === 'w'
                ? captured.capturedByWhite
                : captured.capturedByBlack
            }
          />
        ) : null
      }
      score={leadOf(myColor)}
      clock={clockOf(myIdentity, live && isMyTurn)}
    />
  ) : null

  // Play time runs from the start to now on a live game, and to the last
  // change on an ended one, which is when it ended.
  const playTime = game ? (live ? now : game.updated) - game.created : 0

  const statusPanel = {
    status:
      game && live && game.draw_offer && game.draw_offer === myIdentity ? (
        <>
          {headline}
          <span className='text-muted-foreground font-normal'>
            {' · '}
            {t`Draw offered`}
          </span>
        </>
      ) : (
        headline
      ),
    meta: game ? (
      <>
        <Timer className='size-3.5' aria-hidden='true' />
        {formatTimeUsed(playTime)}
        {' · '}
        {plural(moveList.length, { one: '# move', other: '# moves' })}
      </>
    ) : undefined,
    // Only while the game is on: resigning leaves the offer set on the
    // server, and an ended game showed it, with Accept and Decline the server
    // then refused.
    banner:
      game && live && game.draw_offer && game.draw_offer !== myIdentity ? (
        <DrawOfferBanner
          opponentName={opponentName}
          onAccept={handleDrawAccept}
          onDecline={handleDrawDecline}
          isAccepting={drawAcceptMutation.isPending}
          isDeclining={drawDeclineMutation.isPending}
        />
      ) : undefined,
    menu:
      game && live ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton variant='ghost' label={t`Open game actions`}>
              <MoreHorizontal className='size-4' />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='w-48'>
            {!game.draw_offer && (
              <DropdownMenuItem
                onSelect={handleDrawOffer}
                disabled={drawOfferMutation.isPending}
              >
                <Handshake className='size-4' />
                <Trans>Offer draw</Trans>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setShowResignDialog(true)}>
              <Flag className='size-4' />
              <Trans>Resign</Trans>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : undefined,
    actions:
      !game || live ? undefined : (
        <>
          <Button
            variant='outline'
            size='sm'
            onClick={handleRematch}
            disabled={rematchMutation.isPending}
          >
            <RotateCcw className='size-4' />
            <Trans>Rematch</Trans>
          </Button>
          <Button
            variant='outline'
            size='sm'
            onClick={() => setShowDeleteDialog(true)}
          >
            <Trash2 className='size-4' />
            <Trans>Delete game</Trans>
          </Button>
        </>
      ),
    controls:
      replay.lastIndex > 0 ? (
        <GameReplayControls
          replay={replay}
          labels={{
            first: t`First move`,
            back: t`Previous move`,
            forward: t`Next move`,
            last: t`Last move`,
          }}
        />
      ) : undefined,
  }

  return (
    <>
      <div className='flex h-full flex-col overflow-hidden'>
        <Main className='flex min-h-0 flex-1 overflow-hidden'>
          {/* Left: Board. Narrow views have no side column: the state of
              play, the actions and the replay bar sit with the board. */}
          <GameBoardArea
            banner={gameDetailError ? undefined : statusPanel.banner}
            panel={
              game && !isLoadingDetail && !gameDetailError ? (
                <GameStatusPanel
                  className='px-0 pb-0'
                  {...statusPanel}
                  banner={undefined}
                />
              ) : undefined
            }
          >
            {isLoadingDetail ? (
              <Skeleton className='mx-auto aspect-square w-full max-w-[560px]' />
            ) : gameDetailError ? (
              <GeneralError
                error={gameDetailError}
                minimal
                mode='inline'
                reset={refetchGameDetail}
              />
            ) : game && chess ? (
              <GameBoardFrame
                top={topRow}
                board={
                  <ChessBoard
                    fen={shownFen}
                    myColor={myColor}
                    isMyTurn={isMyTurn}
                    gameStatus={game.status}
                    onMove={handleMove}
                    lastMove={shown ? shown.lastMove : lastMove}
                  />
                }
                bottom={bottomRow}
              />
            ) : game ? (
              // The stored FEN would not load (see the chess useMemo). The
              // board is unrenderable but the rest of the view - chat, resign,
              // delete - stays functional, so the game can still be ended and
              // removed.
              <>
                {topRow}
                <GeneralError minimal />
              </>
            ) : null}
          </GameBoardArea>

          {/* Right: Chat sidebar, plus the mobile sheet through its portal */}
          <GameChatPanels
            sidebarClassName='hidden lg:flex w-72 xl:w-80'
            sidebarAside={
              game ? (
                <GameStatusPanel
                  {...statusPanel}
                  moves={
                    <GameMoveList
                      className='min-h-0'
                      moves={moveList}
                      current={
                        positions.length ? replay.index : moveList.length
                      }
                      onSelect={positions.length ? replay.goTo : undefined}
                    />
                  }
                />
              ) : undefined
            }
            sheetAside={
              moveList.length > 0 ? (
                <GameMoveList
                  moves={moveList}
                  current={positions.length ? replay.index : moveList.length}
                  // The sheet covers the board, so picking a move closes it.
                  onSelect={
                    positions.length
                      ? (position) => {
                          replay.goTo(position)
                          setShowMobileChat(false)
                        }
                      : undefined
                  }
                />
              ) : undefined
            }
            title={<Trans>Chat</Trans>}
            messageList={
              <ChatMessageList
                key={selectedGame.id}
                messagesQuery={messagesQuery}
                chatMessages={chatMessages}
                isLoadingMessages={messagesQuery.isLoading}
                messagesError={messagesQuery.error}
                currentUserIdentity={myIdentity}
              />
            }
            newMessage={newMessage}
            setNewMessage={setNewMessage}
            onSendMessage={handleSendMessage}
            isSending={sendMessageMutation.isPending}
            sendErrorMessage={
              sendMessageMutation.error
                ? getErrorMessage(sendMessageMutation.error, t`Failed to send`)
                : null
            }
            sheetOpen={showMobileChat}
            onSheetOpenChange={setShowMobileChat}
          />
        </Main>
      </div>

      <GameResignDialog
        open={showResignDialog}
        onOpenChange={setShowResignDialog}
        opponentName={opponentName}
        onConfirm={handleResign}
        isPending={resignMutation.isPending}
      />

      <GameDeleteDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        onConfirm={handleDelete}
        isPending={deleteGameMutation.isPending}
      />
    </>
  )
}
