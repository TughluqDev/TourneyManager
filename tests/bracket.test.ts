import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bracket, revise, type Results } from '../src/bracket.ts'

const teams = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    name: String(i + 1),
    members: [String(i)],
    cap: 1,
  }))
const red = { r: 4, b: 2 },
  blue = { r: 4, b: 6 },
  tie = { r: 9, b: 9 }

test('byes and seed order', () => {
  assert.deepEqual(bracket(teams(1), {}).placements, [0])
  assert.equal(bracket(teams(1), {}).games.length, 0)
  const { games } = bracket(teams(5), {})
  assert.deepEqual(
    games.filter((g) => g.r !== undefined && g.b !== undefined).map((g) => [g.r, g.b]),
    [
      [3, 4],
      [1, 2],
    ],
  )
  assert.equal(games.filter((g) => g.lane === 'Lower').length, 3)
})

test('replay ties, finish without reset, undo and correct only dependent scores', () => {
  const a = teams(4)
  let scores: Results = { U1: [tie] }
  assert.equal(bracket(a, scores).games.find((g) => g.id === 'U3')?.r, undefined)
  scores = revise(a, scores, 'U1', red).next
  assert.deepEqual(scores.U1, [tie, red])
  Object.assign(scores, {
    U2: [blue],
    U3: [blue],
    L1: [red],
    L2: [blue],
    F1: [red],
    F2: [blue],
    F3: [blue],
  })
  assert.equal(bracket(a, scores).champion, 0)
  assert.deepEqual(revise(a, scores, 'U1', { r: 8, b: 1 }).reset, [])
  assert.deepEqual(revise(a, scores, 'U1', blue).next, { U1: [tie, blue], U2: [blue] })
  assert.deepEqual(revise(a, scores, 'U3').next, { U1: [tie, red], U2: [blue], L1: [red] })
  assert.deepEqual(revise(a, scores, 'F2', red).reset, ['F3'])
  assert.throws(() => revise(a, scores, 'F3', { r: -1, b: 3 }))
})

test('random playoff runs preserve loss counts, unique placements, no phantom games', () => {
  let seed = 7
  for (let n = 2; n <= 80; n++) {
    const a = teams(n),
      scores: Results = {}
    const losses = Array(n).fill(0)
    while (true) {
      const { champion, games, placements, wins } = bracket(a, scores)
      if (champion !== undefined) {
        assert.equal(placements[0], champion)
        assert.equal(new Set(placements).size, n)
        assert.equal(Math.max(...wins), 2)
        assert.equal(losses[placements[1]], 1 - losses[champion])
        for (const i of placements.slice(2)) assert.equal(losses[i], 2)
        assert.equal(games.filter((g) => g.lane !== 'Final').length, 2 * n - 3)
        break
      }
      const g = games.find((g) => !g.score && g.r !== undefined && g.b !== undefined)!
      assert.ok(g)
      const r = g.r!,
        b = g.b!
      assert.notEqual(r, b)
      assert.equal(losses[r], g.lane === 'Lower' ? 1 : 0)
      assert.equal(losses[b], g.lane === 'Upper' ? 0 : 1)
      seed = (seed * 16807) % 2147483647
      const win = seed % 2 ? red : blue
      scores[g.id] = [win]
      if (g.lane !== 'Final') losses[win === red ? b : r]++
    }
  }
})
