import { test } from 'node:test'
import assert from 'node:assert/strict'
import { draft, eligible, points, rankings, schedule, turn } from '../src/engine.ts'
import type { Match } from '../src/engine.ts'

const roster = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: String(i), name: 'Driver ' + i, div: 0 }))
const rows = (n: number) => rankings(roster(n), [], 88).sort((a, b) => Number(a.id) - Number(b.id))

test('random schedules preserve fields, counted appearances, opponent and color balance', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const n = 2 + (seed % 35)
    const k = 1 + ((seed * 19) % 43)
    const players = roster(n * 2 + 1).map((p, i) => ({ ...p, div: i % 2 }))
    const ms = schedule(players, k, seed)
    assert.equal(new Set(ms.map((m) => m.id)).size, ms.length)
    for (const m of ms) {
      assert.notEqual(m.r, m.b)
      assert.equal(players[Number(m.r)]!.div, m.div)
      assert.equal(players[Number(m.b)]!.div, m.div)
      if (m.sur) assert.ok([m.r, m.b].includes(m.sur))
    }
    assert.equal(ms.filter((m) => m.sur).length, k % 2)
    for (const p of players) {
      const games = ms.filter((m) => m.r === p.id || m.b === p.id)
      assert.equal(games.filter((m) => m.sur !== p.id).length, k)
      assert.ok(Math.abs(games.filter((m) => m.r === p.id).length * 2 - games.length) <= 1)
      const repeats = players
        .filter((q) => p.div === q.div && q.id !== p.id)
        .map((q) => games.filter((m) => m.r === q.id || m.b === q.id).length)
      assert.ok(Math.max(...repeats) - Math.min(...repeats) <= 1)
    }
  }
})

test('schedules are reproducible and reject impossible inputs', () => {
  const run = (seed: number) => schedule(roster(11), 6, seed)
  assert.deepEqual(run(112), run(112))
  assert.notDeepEqual(run(112), run(113))
  assert.throws(() => schedule(roster(1), 2, 1))
  assert.throws(() => schedule(roster(3), 1.5, 1))
  assert.throws(() => schedule([...roster(2), ...roster(1)], 1, 1))
})

test('achievement bits, ties, forfeiture and surrogate exclusion', () => {
  const score = { r: 30, b: 20, rb: 7, bb: 5 }
  assert.equal(points(score, 'r'), 6)
  assert.equal(points(score, 'b'), 2)
  assert.equal(points({ ...score, b: 30 }, 'r'), 4)
  assert.equal(points({ ...score, ff: 'r' }, 'r'), 0)
  assert.equal(points({ ...score, ff: 'r' }, 'b'), 5)
  const matches: Match[] = [
    { id: '1', r: '0', b: '1', div: 0, score },
    { id: '2', r: '1', b: '2', div: 0, score, sur: '1' },
    { id: '3', r: '2', b: '0', div: 0, score: { ...score, ff: 'r' } },
    { id: '4', r: '1', b: '0', div: 0, score: { ...score, r: 20 } },
    { id: '5', r: '1', b: '0', div: 0 },
  ]
  const table = rankings(roster(3), matches, 99)
  assert.deepEqual(
    table.map((p) => [p.id, p.played, p.w, p.l, p.t, p.rp, p.rs, p.high]),
    [
      ['0', 3, 2, 0, 1, 14, 4.67, 30],
      ['1', 2, 0, 1, 1, 6, 3, 20],
      ['2', 2, 0, 2, 0, 2, 1, 20],
    ],
  )
  assert.equal(table[0]!.rate, 200 / 3)
  assert.equal(table[0]!.avg, 70 / 3)
})

test('equal ranking scores use average then stable seed independent of player order', () => {
  const players = roster(12)
  const ms = schedule(players, 1, 9)
  ms.forEach((m, i) => {
    m.score = { r: i, b: i, rb: 0, bb: 0 }
  })
  const table = rankings(players, ms, 7)
  assert.equal(table[0]!.avg, 5)
  assert.equal(table[11]!.avg, 0)
  assert.deepEqual(table, rankings(players.reverse(), ms, 7))
})

test('captain selection promotes in rank order, undo restores roster, snake skips short team', () => {
  const r = rows(8)
  const run = (...picks: string[]) => draft(r, 3, picks, false)
  assert.deepEqual(
    run('1').map((t) => t.members),
    [['0', '1'], ['2'], ['3']],
  )
  assert.deepEqual(
    run().map((t) => t.members),
    [['0'], ['1'], ['2']],
  )
  const picks = ['1', '4', '5', '6', '7']
  assert.deepEqual(
    picks.map((_, i) => turn(run(...picks.slice(0, i)))),
    [0, 1, 2, 1, 0],
  )
  assert.equal(turn(run(...picks)), -1)
  assert.throws(() => run('1', '1'))
  assert.throws(() => run('1', '0'))
  assert.throws(() => run('missing'))
})

test('all draft sizes finish with exactly the eligible players, including solo and withdrawal', () => {
  for (let n = 2; n <= 32; n++)
    for (const size of [2, 3])
      for (const solo of [true, false]) {
        const r = rows(n)
        const active = r.slice(0, n - Number(!solo && n % size === 1))
        const picks: string[] = []
        let a = draft(r, size, picks, solo)
        while (turn(a) >= 0) {
          const player = active.find((p) => eligible(a, turn(a), p.id))
          assert.ok(player)
          picks.push(player.id)
          assert.ok(picks.length <= n)
          a = draft(r, size, picks, solo)
        }
        assert.ok(a.every((team) => team.members.length === team.cap))
        assert.deepEqual(a.flatMap((t) => t.members).sort(), active.map((p) => p.id).sort())
      }
})
