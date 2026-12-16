import type { Alliance } from './engine'

export type Points = { r: number; b: number }
export type Results = Record<string, Points[]>
type Source = { seed?: number; from?: string; loss?: boolean }
export type Game = {
  id: string
  lane: 'Upper' | 'Lower' | 'Final'
  round: number
  slot: number
  red: Source
  blue: Source
  r?: number
  b?: number
  score?: Points
  winner?: number
  history: Points[]
}

// An absent source is a bye. A source with no seed yet is a pending result.
type Slot = Source | undefined

export function bracket(a: Alliance[], results: Results) {
  const games: Game[] = []
  const eliminated: { round: number; seed: number }[] = []
  const counts = { Upper: 0, Lower: 0, Final: 0 }
  let champion: number | undefined
  const wins = [0, 0]
  function play(lane: Game['lane'], round: number, slot: number, red: Slot, blue: Slot): [Slot, Slot] {
    if (!red || !blue) return [red ?? blue, undefined]
    const id = lane[0] + ++counts[lane]
    const r = red.seed,
      b = blue.seed
    const history = r === undefined || b === undefined ? [] : (results[id] ?? [])
    const last = history.at(-1)
    const score = last && last.r !== last.b ? last : undefined
    const winner = score && (score.r > score.b ? r : b)
    const loser = score && (score.r > score.b ? b : r)
    games.push({ id, lane, round, slot, red, blue, r, b, score, winner, history })
    if (lane !== 'Upper' && loser !== undefined) {
      if (lane === 'Final') {
        if (++wins[winner === r ? 0 : 1] === 2) {
          champion = winner
          eliminated.push({ round: Infinity, seed: loser })
        }
      } else eliminated.push({ round, seed: loser })
    }
    return [
      { seed: winner, from: id },
      { seed: loser, from: id, loss: true },
    ]
  }

  // Fold the seed list so the top two seeds occupy opposite halves.
  let order = [0]
  while (order.length < a.length) {
    const max = 2 * order.length - 1
    order = order.flatMap((seed) => [seed, max - seed])
  }
  let upper: Slot[] = order.map((seed) => (seed < a.length ? { seed } : undefined))
  let lower: Slot[] = []
  function pairs(lane: Game['lane'], round: number, slots: Slot[]) {
    return Array.from({ length: slots.length / 2 }, (_, i) =>
      play(lane, round, i, slots[2 * i], slots[2 * i + 1]),
    )
  }
  for (let round = 1; upper.length > 1; round++) {
    const outcomes = pairs('Upper', round, upper)
    upper = outcomes.map(([win]) => win)
    const drops = outcomes.map(([, loss]) => loss)
    if (round === 1) lower = drops
    else {
      lower = pairs('Lower', 2 * round - 3, lower).map(([win]) => win)
      // Cross halves on alternate drops to separate previous opponents.
      if (round % 2 === 0) drops.reverse()
      lower = lower.map((entry, i) => play('Lower', 2 * round - 2, i, entry, drops[i])[0])
    }
  }
  if (a.length === 1) champion = 0
  for (let i = 1; i <= 3 && a.length > 1; i++) {
    const [win] = play('Final', i, 0, upper[0], lower[0])
    if (win?.seed === undefined || champion !== undefined) break
  }
  const placements = eliminated.sort((x, y) => y.round - x.round || x.seed - y.seed).map((x) => x.seed)
  if (champion !== undefined) placements.unshift(champion)
  return { games, champion, placements, wins }
}

// Rebuild in dependency order. A correction may leave the other side of
// the bracket intact, even when many games have been played since.
export function revise(a: Alliance[], results: Results, id: string, points?: Points) {
  const previous = bracket(a, results).games
  const game = previous.find((g) => g.id === id)
  if (!game || game.r === undefined || game.b === undefined) throw Error('Match unavailable')
  if (points && ![points.r, points.b].every((n) => Number.isSafeInteger(n) && n >= 0))
    throw Error('Enter two whole, non-negative scores')
  const next = { ...results }
  const history = game.history.slice()
  if (!points || game.score) history.pop()
  if (points) history.push(points)
  if (history.length) next[id] = history
  else delete next[id]

  const reset: string[] = []
  let current = bracket(a, next).games
  for (const old of previous) {
    if (!old.history.length || old.id === id) continue
    const now = current.find((g) => g.id === old.id)
    if (!now || old.r !== now.r || old.b !== now.b || !now.history.length) {
      delete next[old.id]
      reset.push(old.id)
      current = bracket(a, next).games
    }
  }
  return { next, reset }
}
