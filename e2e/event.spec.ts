import { expect, test, type Page } from '@playwright/test'
import type { EventData } from '../src/model'

test('two odd fields, snake draft, five-alliance bracket and persisted championship', async ({
  page,
  context,
}) => {
  const errors: string[] = []
  function monitor(tab: Page) {
    tab.on('pageerror', (e) => errors.push(e.message))
    tab.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    tab.on('dialog', (dialog) => dialog.accept())
  }
  monitor(page)
  const button = (name: string) =>
    page.getByRole('button', { name: new RegExp('^' + name + '$', 'i') }).first()
  const click = (name: string) => button(name).click()
  async function capture(name: string, tab = page) {
    await tab.evaluate(() => document.fonts.ready)
    await tab.evaluate(() => window.scrollTo(0, 0))
    await tab.screenshot({ path: 'shots/' + name + '.png', animations: 'disabled', fullPage: true })
    expect(
      await tab.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      name,
    ).toBeLessThanOrEqual(1)
    expect(
      await tab.evaluate(() =>
        Array.from(document.images)
          .filter((i) => !i.naturalWidth)
          .map((i) => i.src),
      ),
    ).toEqual([])
  }
  async function score(red: number, blue: number) {
    await page.getByLabel('Red score').fill(String(red))
    await page.getByLabel('Blue score').fill(String(blue))
    const saved = page.waitForResponse(
      (r) => r.url().includes('/api/events/') && r.request().method() === 'PUT',
    )
    await click('Save score')
    expect((await saved).ok()).toBeTruthy()
  }
  await page.goto('/')
  await click('Events')
  await page.getByPlaceholder('Tournament name').fill('Ontario Open ' + Date.now())
  await click('Create event')
  await click('Participants')
  const names = [
    'Ion',
    'Quartz',
    'Switch',
    'Rocket',
    'Orbit',
    'Zenith',
    'Raven',
    'Comet',
    'Pulsar',
    'Steel',
    'Fusion',
    'Vortex',
    'Atlas',
    'Sonic',
  ]
  await page.locator('textarea').fill(names.join('\n'))
  await click('Add players')
  await click('Shuffle divisions')
  await capture('participants')
  await click('Settings')
  await capture('settings')
  await click('Qualifications')
  await click('Generate schedule')
  await click('Start qualifications')
  await expect(button('Score')).toBeVisible()
  await capture('qualifications')
  const id = await page.evaluate(() => localStorage.event)
  const snapshot = async (): Promise<{ data: EventData }> => {
    const response = await page.request.get('/api/events/' + id)
    expect(response.ok()).toBeTruthy()
    return response.json()
  }
  const display = await context.newPage()
  monitor(display)
  await display.goto('/?display=' + id)
  await expect(
    display
      .getByText(
        /Ion|Quartz|Switch|Rocket|Orbit|Zenith|Raven|Comet|Pulsar|Steel|Fusion|Vortex|Atlas|Sonic/i,
      )
      .first(),
  ).toBeVisible()
  await capture('audience', display)
  // Seven players per field, three counted matches each plus one surrogate.
  for (let i = 0; i < 22; i++) {
    await click('Score')
    if (i === 0) await capture('score')
    await score(150 + i, 100 + i)
  }
  await click('Overview')
  await capture('overview')
  await click('Rankings')
  const { data } = await snapshot()
  expect(data.matches.filter((m) => m.sur)).toHaveLength(2)
  const wins = data.players.map((p) => {
    const counted = data.matches.filter((m) => m.sur !== p.id && (m.r === p.id || m.b === p.id))
    expect(counted).toHaveLength(3)
    expect(counted.every((m) => m.score && m.score.r > m.score.b)).toBe(true)
    return counted.filter((m) => m.r === p.id).length
  })
  for (const name of names) await expect(page.getByText(name, { exact: true }).first()).toBeVisible()
  await expect(page.getByText(Math.max(...wins).toFixed(2), { exact: true }).first()).toBeVisible()
  await capture('rankings')
  await click('Qualifications')
  await click('Finalize qualifications')
  await click('Alliance Selection')
  await expect(button('Invite')).toBeVisible()
  await capture('draft')
  for (let i = 0; i < 9; i++) {
    await click('Invite')
    await click('Accept')
  }
  await click('Start playoffs')
  await click('Playoffs')
  const next = page.locator('.po-ready').first()
  await expect(next).toBeVisible()
  await capture('playoffs')
  // Four upper, three lower and two straight wins in the grand final.
  for (let i = 0; i < 9; i++) {
    await next.click()
    await score(325 + i, 292)
  }
  await click('Finalize playoffs')
  await click('Results')
  await expect(page.getByText(/champion/i).first()).toBeVisible()
  await capture('results')
  await expect(display.getByText(/champion/i).first()).toBeVisible({ timeout: 10_000 })
  await capture('reveal', display)
  const final = await snapshot()
  expect(final.data.stage).toBe(4)
  expect(final.data.actions.filter((a) => a.accept)).toHaveLength(9)
  expect(Object.keys(final.data.results).sort()).toEqual([
    'F1',
    'F2',
    'L1',
    'L2',
    'L3',
    'U1',
    'U2',
    'U3',
    'U4',
  ])
  await page.reload()
  await click('Results')
  await expect(page.getByText(/champion/i).first()).toBeVisible()
  expect(await snapshot()).toEqual(final)
  expect(errors).toEqual([])
})
