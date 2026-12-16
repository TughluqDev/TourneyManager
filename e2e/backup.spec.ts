import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

test('bonus, forfeit, score correction, undo and JSON round trip', async ({
  page,
  request,
}) => {
  const data = JSON.parse(readFileSync('demo.json', 'utf8'))
  data.name = 'Replay test ' + Date.now()
  const event = await (await request.post('/api/events', { data })).json()
  await page.addInitScript((id) => (localStorage.event = id), event.id)
  page.on('dialog', (d) => d.accept())
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true }).first()
  const change = async (name: string) => {
    const saved = page.waitForResponse((r) => r.request().method() === 'PUT')
    await button(name).click()
    return (await (await saved).json()).data
  }
  await page.goto('/')
  await button('Qualifications').click()
  await button('Edit').click()
  await page.getByLabel('Red score').fill('350')
  await page.getByLabel('Blue score').fill('100')
  await page.getByLabel('Forfeit').first().check()
  await page.getByLabel('Energized').last().check()
  const corrected = await change('Save score')
  expect(corrected.matches[0].score.ff).toBe('r')
  expect(corrected.matches[0].score.bb & 1).toBe(1)
  await button('Edit').click()
  const replay = await change('Undo / replay')
  expect(replay.matches[0].score).toBeUndefined()
  await button('Settings').click()
  const download = page.waitForEvent('download')
  await button('Download JSON').click()
  const file = await (await download).path()
  const uploaded = page.waitForResponse((r) => r.request().method() === 'POST')
  await page
    .locator('#su-file')
    .setInputFiles({
      name: 'restore.json',
      mimeType: 'application/json',
      buffer: readFileSync(file),
    })
  const restored = await (await uploaded).json()
  expect(restored.id).not.toEqual(event.id)
  expect(restored.data).toEqual(replay)
})
