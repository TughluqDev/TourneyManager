export type Player = { id: string; name: string; div: number }
export type Score = { r: number; b: number; rb: number; bb: number; ff?: string }
export type Match = { id: string; r: string; b: string; div: number; sur?: string; score?: Score }
export type Alliance = { name: string; members: string[]; cap: number }
export type Row = Player & {
  rank: number
  played: number
  w: number
  l: number
  t: number
  rp: number
  rs: number
  avg: number
  high: number
  rate: number
}

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), seed | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(list: T[], rand: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const item = list[j]!
    list[j] = list[i]!
    list[i] = item
  }
  return list
}

type Pair = [string, string]

// Orient closed trails so each player gets equal colors, within one appearance.
// A temporary vertex joins odd degree players to make every degree even.
function balance(pairs: Pair[]) {
  const edges = new Map<string | null, number[]>()
  const all: [string | null, string | null][] = [...pairs]
  function connect(id: string | null, i: number) {
    if (!edges.has(id)) edges.set(id, [])
    edges.get(id)!.push(i)
  }
  pairs.forEach(([a, b], i) => {
    connect(a, i)
    connect(b, i)
  })
  for (const [id, list] of edges) {
    if (id !== null && list.length % 2) {
      connect(id, all.length)
      connect(null, all.length)
      all.push([id, null])
    }
  }
  const seen = new Set<number>()
  for (const start of edges.keys()) {
    let from: string | null = start
    while (true) {
      const i = edges.get(from)!.pop()
      if (i === undefined) break
      if (seen.has(i)) continue
      seen.add(i)
      const edge = all[i]!
      const to: string | null = edge[0] === from ? edge[1] : edge[0]
      if (from !== null && to !== null) pairs[i] = [from, to]
      from = to
    }
  }
}

function field(ids: string[], div: number, count: number, rand: () => number) {
  const n = ids.length
  if (n < 2) throw new Error('Each division needs at least two players.')
  const pairs: Pair[] = []
  const last = new Map<string, number>()
  const rest = (id: string) => pairs.length - (last.get(id) ?? -n)
  function add(a: string, b: string) {
    last.set(a, pairs.length)
    last.set(b, pairs.length)
    pairs.push([a, b])
  }
  let surrogate: string | undefined
  for (let left = count; left > 0; left -= n - 1) {
    shuffle(ids, rand)
    const rounds = Math.min(left, n - 1)
    if (n % 2 === 0) {
      // Circle method. Favor the longest-rested pair at each round boundary.
      for (let r = 0; r < rounds; r++) {
        const round: Pair[] = []
        for (let i = 0; i < n / 2; i++) round.push([ids[i]!, ids[n - 1 - i]!])
        const priority = ([a, b]: Pair) => Math.min(rest(a), rest(b))
        shuffle(round, rand).sort((a, b) => priority(b) - priority(a))
        for (const [a, b] of round) add(a, b)
        ids.splice(1, 0, ids.pop()!)
      }
    } else {
      // Walecki decomposition into edge-disjoint Hamiltonian cycles.
      // Taking every second edge spreads appearances evenly. Half a cycle
      // plus one edge duplicates only the starting player for an odd round.
      for (let r = 0; r < rounds; r += 2) {
        const cycle = [ids[n - 1]!]
        for (let i = 0; i < n - 1; i++) {
          const offset = i % 2 ? -(i + 1) / 2 : i / 2
          cycle.push(ids[(n - 1 + r / 2 + offset) % (n - 1)]!)
        }
        let start = 0
        const priority = (i: number) => Math.min(rest(cycle[i]!), rest(cycle[(i + 1) % n]!))
        for (let i = 1; i < n; i++) if (priority(i) > priority(start)) start = i
        const partial = r + 1 === rounds
        if (partial) surrogate = cycle[start]
        for (let j = 0; j < (partial ? (n + 1) / 2 : n); j++) {
          add(cycle[(start + 2 * j) % n]!, cycle[(start + 2 * j + 1) % n]!)
        }
      }
    }
  }
  balance(pairs)
  return pairs.map(([r, b], i): Match => ({
    id: '',
    div,
    r,
    b,
    ...(surrogate !== undefined && i === pairs.length - 1 ? { sur: surrogate } : {}),
  }))
}

export function schedule(players: Player[], count: number, seed: number): Match[] {
  if (!Number.isSafeInteger(count) || count < 1) throw new Error('Enter a positive whole match count.')
  if (!players.length || new Set(players.map((p) => p.id)).size !== players.length)
    throw new Error('Register distinct players before scheduling.')
  const rand = random(seed)
  const queues = [...new Set(players.map((p) => p.div))].sort().map((div) =>
    field(
      players.filter((p) => p.div === div).map((p) => p.id),
      div,
      count,
      rand,
    ),
  )
  const matches: Match[] = []
  for (let i = 0; i < Math.max(...queues.map((q) => q.length)); i++) {
    for (const queue of queues) {
      const m = queue[i]
      if (m) matches.push({ ...m, id: 'Q' + (matches.length + 1) })
    }
  }
  return matches
}

type Side = 'r' | 'b'
const other = (side: Side) => (side === 'r' ? 'b' : 'r')
function outcome(score: Score, side: Side) {
  if (score.ff === side) return 'l'
  if (score.ff === other(side) || score[side] > score[other(side)]) return 'w'
  return score.r === score.b ? 't' : 'l'
}

export function points(score: Score, side: Side) {
  if (score.ff === side) return 0
  const bonus = side === 'r' ? score.rb : score.bb
  return (
    { w: 3, l: 0, t: 1 }[outcome(score, side)] + (bonus & 1) + ((bonus >> 1) & 1) + ((bonus >> 2) & 1)
  )
}

export function rankings(players: Player[], matches: Match[], seed: number): Row[] {
  const rows = new Map<string, Row>()
  const tie = new Map<string, number>()
  // Keep the same draw when switching between division and master tables.
  for (const { id } of players) {
    let hash = seed | 0
    for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619)
    tie.set(id, random(hash)())
  }
  for (const p of players)
    rows.set(p.id, {
      ...p,
      rank: 0,
      played: 0,
      w: 0,
      l: 0,
      t: 0,
      rp: 0,
      rs: 0,
      avg: 0,
      high: 0,
      rate: 0,
    })
  for (const m of matches) {
    const s = m.score
    if (!s) continue
    for (const side of ['r', 'b'] as const) {
      const row = rows.get(m[side])
      if (!row || row.id === m.sur) continue
      const value = s.ff === side ? 0 : s[side]
      row.played++
      row[outcome(s, side)]++
      row.rp += points(s, side)
      row.avg += value
      row.high = Math.max(row.high, value)
    }
  }
  for (const row of rows.values())
    if (row.played) {
      row.rs = Math.round((row.rp * 100) / row.played) / 100
      row.avg /= row.played
      row.rate = (row.w * 100) / row.played
    }
  return [...rows.values()]
    .sort(
      (a, b) =>
        b.rs - a.rs || b.avg - a.avg || tie.get(a.id)! - tie.get(b.id)! || a.id.localeCompare(b.id),
    )
    .map((row, i) => ({ ...row, rank: i + 1 }))
}

export function turn(a: Alliance[]) {
  const first = a.findIndex((t) => t.members.length === 1 && t.cap > 1)
  if (first >= 0) return first
  for (let i = a.length - 1; i >= 0; i--) if (a[i]!.members.length < a[i]!.cap) return i
  return -1
}

export function eligible(a: Alliance[], index: number, id: string) {
  if (index < 0 || turn(a) !== index) return false
  const team = a.findIndex((t) => t.members.includes(id))
  return team < 0 || (team > index && a[team]!.members.length === 1 && a[team]!.cap > 1)
}

export function draft(rows: Row[], size: number, picks: string[], solo: boolean): Alliance[] {
  if (size !== 2 && size !== 3) throw new Error('Choose two or three players per alliance.')
  const pool = rows.map((row) => row.id)
  if (!solo && pool.length % size === 1) pool.pop()
  const a: Alliance[] = []
  const n = pool.length
  for (let i = 0; i < n; i += size) {
    a.push({ name: 'Alliance ' + (a.length + 1), members: [pool.shift()!], cap: Math.min(n - i, size) })
  }
  for (const id of picks) {
    const index = turn(a)
    if (!eligible(a, index, id)) throw new Error('This participant is already committed.')
    const captain = a.findIndex((t) => t.members[0] === id)
    if (captain >= 0) {
      for (let i = captain; i < a.length - 1; i++) a[i]!.members = a[i + 1]!.members
      a[a.length - 1]!.members = [pool.shift()!]
    } else {
      const position = pool.indexOf(id)
      if (position < 0) throw new Error('Participant is unavailable.')
      pool.splice(position, 1)
    }
    a[index]!.members.push(id)
  }
  return a
}
