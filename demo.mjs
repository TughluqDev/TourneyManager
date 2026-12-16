import { schedule } from './src/engine.ts'
import { writeFileSync } from 'node:fs'
const players =
  'Ironclad Nova Apex Kestrel Voltage Helix Vector Onyx Blitz Pulse Vortex Zenith Gemini Talon Orion Flux Raptor Comet Striker Atlas Ember Cobalt Spark Falcon'
    .split(' ')
    .map((name, i) => ({ name, id: 'p' + i, div: i % 2 }))
const matches = schedule(players, 6, 2026)
let x = 231
function rand(n) {
  x = (x * 16807) % 2147483647
  return x % n
}
matches
  .slice(0, 30)
  .forEach((m) => (m.score = { r: 90 + rand(240), b: 90 + rand(240), rb: rand(8), bb: rand(8) }))
writeFileSync(
  'demo.json',
  JSON.stringify(
    {
      version: 1,
      name: 'Ontario Invitational',
      stage: 1,
      divs: ['Technology', 'Science'],
      count: 6,
      size: 3,
      seed: 2026,
      players,
      matches,
      solo: true,
      actions: [],
      titles: {},
      results: {},
    },
    null,
    2,
  ),
)
