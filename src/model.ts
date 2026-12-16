import { schedule, rankings, draft, turn, eligible, type Player, type Match } from './engine.ts'
import { bracket, type Results } from './bracket.ts'
export type EventData = {
  version: 1
  latest?: string
  name: string
  stage: number
  divs: string[]
  count: number
  size: number
  seed: number
  players: Player[]
  matches: Match[]
  solo: boolean
  soloForfeit?: string
  actions: { id: string; accept: boolean }[]
  titles: Record<number, string>
  results: Results
  invite?: string
}
export function fresh(name: string): EventData {
  return {
    version: 1,
    name,
    stage: 0,
    divs: ['Technology', 'Science'],
    count: 3,
    size: 3,
    seed: 0,
    players: [],
    matches: [],
    solo: true,
    actions: [],
    titles: {},
    results: {},
  }
}
export function derive(e: EventData) {
  const rows = rankings(e.players, e.matches, e.seed)
  const pool = rows.length % e.size === 1 && !e.solo ? rows.slice(0, -1) : rows
  const rosters = draft(
    rows,
    e.size,
    e.actions.filter((x) => x.accept).map((x) => x.id),
    e.solo,
  ).map((t, i) => ({ ...t, name: e.titles[i] || t.name }))
  const index = turn(rosters)
  // Replay picks with every captain present, then remove only the completed solo roster.
  const final = rosters.at(-1)
  const soloId = index === -1 && final?.cap === 1 ? final.members[0] : undefined
  const a = soloId && e.soloForfeit === soloId ? rosters.slice(0, -1) : rosters
  const candidates = pool.filter(
    (p) => eligible(a, index, p.id) && !e.actions.some((x) => x.id === p.id && !x.accept),
  )
  return { rows, pool, a, index, candidates, soloId, po: bracket(a, e.results) }
}
export function validate(e: EventData) {
  const check = (ok: unknown) => {
    if (!ok) throw Error('Invalid or inconsistent tournament backup.')
  }
  const label = (s: string) => typeof s === 'string' && s.trim() && s.length <= 120
  const num = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max
  check(!e.latest || typeof e.latest === 'string')
  check(
    e.version === 1 &&
      label(e.name) &&
      num(e.stage, 4) &&
      [2, 3].includes(e.size) &&
      num(e.count, 100) &&
      e.count &&
      num(e.seed, 4294967295) &&
      typeof e.solo === 'boolean',
  )
  check([1, 2].includes(e.divs.length) && e.divs.every(label) && new Set(e.divs).size === e.divs.length)
  check(
    Array.isArray(e.divs) &&
      Array.isArray(e.matches) &&
      Array.isArray(e.players) &&
      !Array.isArray(e.results) &&
      !Array.isArray(e.titles) &&
      typeof e.titles === 'object' &&
      typeof e.results === 'object',
  )
  check(
    e.players.every(
      (p) => label(p.name) && /^[a-zA-Z0-9-]+$/.test(p.id) && num(p.div, e.divs.length - 1),
    ) && new Set(e.players.map((p) => p.id)).size === e.players.length,
  )
  check(!e.stage || e.matches.length)
  if (e.matches.length) {
    const expected = schedule(e.players, e.count, e.seed)
    check(expected.length === e.matches.length)
    e.matches.forEach((m, i) => {
      const x = expected[i],
        s = m.score
      check(m.id === x.id && m.div === x.div && m.r === x.r && m.b === x.b && m.sur === x.sur)
      if (s)
        check(
          e.stage &&
            num(s.r, 999999) &&
            num(s.b, 999999) &&
            num(s.rb, 7) &&
            num(s.bb, 7) &&
            [undefined, 'r', 'b'].includes(s.ff),
        )
      else check(e.stage < 2)
    })
  }
  check(
    Object.values(e.titles).every(label) &&
      Array.isArray(e.actions) &&
      (!e.actions.length || e.stage >= 2),
  )
  for (const [i, x] of e.actions.entries())
    check(
      typeof x.accept === 'boolean' &&
        derive({ ...e, actions: e.actions.slice(0, i), results: {} }).candidates.some(
          (p) => p.id === x.id,
        ),
    )
  const { index, candidates, po, soloId } = derive(e)
  check(e.soloForfeit === undefined || (e.stage >= 2 && e.soloForfeit === soloId))
  check(!e.invite || (e.stage === 2 && candidates.some((p) => p.id === e.invite)))
  check(e.stage < 3 || index === -1)
  check(e.stage < 4 || po.champion !== undefined)
  for (const [id, list] of Object.entries(e.results)) {
    const g = po.games.find((g) => g.id === id)
    check(
      list.length > 0 &&
        e.stage >= 3 &&
        g &&
        g.r !== undefined &&
        g.b !== undefined &&
        Array.isArray(list) &&
        list.every(
          (s, i) => num(s.r, 999999) && num(s.b, 999999) && (s.r === s.b || i === list.length - 1),
        ),
    )
  }
  return e
}
