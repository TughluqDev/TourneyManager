import { test, expect } from '@playwright/test'
import { derive, fresh, validate } from '../src/model'
import { schedule } from '../src/engine'

for (const size of [2, 3]) {
  test(`solo forfeit after captain promotion with teams of ${size}`, async ({ page, request }) => {
    const data = fresh('Solo test ' + Date.now())
    data.size = size
    data.divs = ['Technology']
    data.players = Array.from({ length: 2 * size + 1 }, (_, i) => ({
      id: 'p' + i, name: 'Player ' + i, div: 0,
    }))
    data.matches = schedule(data.players, data.count, data.seed).map(m => ({
      ...m, score: { r: 5, b: 3, rb: 0, bb: 0 },
    }))
    data.stage = 2
    const { rows } = derive(data)
    // Pick the second captain, then the last seed. Neither can be withdrawn.
    for (const row of [rows[1], rows.at(-1)!])
      data.actions.push({ id: row.id, accept: true })
    while (derive(data).index !== -1)
      data.actions.push({ id: derive(data).candidates[0].id, accept: true })
    const { soloId, a } = derive(validate(data))
    expect(soloId).toBe(rows[3].id)
    const event = await (await request.post('/api/events', { data })).json()
    await page.addInitScript(id => localStorage.event = id, event.id)
    page.on('dialog', dialog => dialog.accept())
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
    async function save(name: string) {
      const response = page.waitForResponse(r => r.request().method() === 'PUT')
      await click(name)
      return validate((await (await response).json()).data)
    }
    await page.goto('/')
    await click('Alliance Selection')
    const withdrawn = await save('Forfeit solo alliance')
    expect(withdrawn.soloForfeit).toBe(soloId)
    expect(derive(withdrawn).a).toEqual(a.slice(0, -1))
    await page.reload()
    await click('Alliance Selection')
    expect(derive(await save('Restore solo alliance')).a).toEqual(a)
    await save('Forfeit solo alliance')
    const playoffs = await save('Start playoffs')
    expect(playoffs.stage).toBe(3)
    expect(derive(playoffs).a).toEqual(a.slice(0, -1))
    expect(playoffs.matches).toEqual(data.matches)
  })
}
