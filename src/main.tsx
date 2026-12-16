import { useState, useEffect, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  Users,
  Flag,
  ListOrdered,
  Handshake,
  Network,
  Trophy,
  Settings as Gear,
  Monitor,
  ChevronDown,
  Plus,
  X,
  ArrowRight,
  Activity,
  Check,
  Download,
  Maximize2,
  Radio,
  ChevronRight,
  Layers,
  Target,
  ArrowUpDown,
  RotateCcw,
  Search,
  FolderOpen,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import { Button as B } from './button'
import { Participants, Settings } from './Setup'
import { derive, fresh, type EventData } from './model'
import { schedule, points, type Match, type Row, type Score } from './engine'
import Bracket from './Bracket.tsx'
const display = new URLSearchParams(location.search).get('display')
const pages = [
  'Overview',
  'Participants',
  'Qualifications',
  'Rankings',
  'Alliance Selection',
  'Playoffs',
  'Results',
  'Settings',
]
const icons = [LayoutDashboard, Users, Flag, ListOrdered, Handshake, Network, Trophy, Gear]
const stages = ['Setup', 'Qualifications', 'Alliance Selection', 'Playoffs', 'Championship']
const path = '/api/events'
type Snapshot = { id: string; rev: number; data: EventData }
async function api(resource = '', method = 'GET', body?: EventData) {
  const res = await fetch(path + resource, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json()
  if (!res.ok) throw Error(json.error || 'Request failed')
  return json
}
function Modal({ children, title, close }: { children: ReactNode; title: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    ref.current?.querySelector('input')?.focus()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="between mb-5">
        <h2>{title}</h2>
        <B variant="ghost" aria-label="Close" onClick={close}>
          <X />
        </B>
      </div>
      {children}
    </dialog>
  )
}
const logo = (
  <div className="brand row">
    <img src="/mark.svg" width="38" alt="" />
    FIELD<span>OPS</span>
  </div>
)
function App() {
  const [snap, set] = useState<Snapshot>(),
    [list, setList] = useState<{ id: string; name: string }[]>([]),
    [events, show] = useState(false),
    [error, warn] = useState(''),
    [page, go] = useState(0),
    [busy, setBusy] = useState(false)
  const lock = useRef(false)
  function select(s?: Snapshot) {
    set(s)
    go(0)
    show(!s)
    if (s && !display) localStorage.event = s.id
  }
  async function load() {
    try {
      if (display) {
        const s = await api('/' + display)
        set((prev) => (prev && prev.rev >= s.rev ? prev : s))
      } else {
        const items = await api()
        setList(items)
        const id = items.find((x: Snapshot) => x.id === localStorage.event)?.id || items[0]?.id
        select(id ? await api('/' + id) : undefined)
      }
      warn('')
    } catch (err) {
      warn(String(err))
    }
  }
  useEffect(() => {
    load()
    if (display) {
      const id = setInterval(load, 1400)
      return () => clearInterval(id)
    }
  }, [])
  async function update(method: string, data?: EventData) {
    if (lock.current) {
      alert('The previous change is still saving. Please retry.')
      return
    }
    lock.current = true
    setBusy(true)
    try {
      const s = await api(method === 'POST' ? '' : '/' + snap!.id + '?rev=' + snap!.rev, method, data)
      if (method === 'DELETE') await load()
      else if (method === 'POST') select(s)
      else set(s)
      warn('')
    } catch (err) {
      warn(String(err))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <div aria-busy={busy}>
      {error && (
        <div className="error">
          {error} <B onClick={() => location.reload()}>Reload</B>
        </div>
      )}
      {!display && (
        <header>
          <div className="wrap between top">
            <div className="row">
              {logo}
              <span className="divider" />
              <B
                variant="ghost"
                onClick={async () => {
                  try {
                    setList(await api())
                    show(true)
                  } catch (err) {
                    warn(String(err))
                  }
                }}
              >
                <FolderOpen />
                Events
                <ChevronDown />
              </B>
            </div>
            {snap && (
              <div className="row">
                <small className="saved">
                  <i />
                  {busy ? 'Saving' : 'All changes saved'}
                </small>
                <B variant="outline" asChild>
                  <a target="_blank" href={'/?display=' + snap.id}>
                    <Monitor />
                    Audience display
                  </a>
                </B>
                <B variant="ghost" aria-label="Settings" onClick={() => go(7)}>
                  <Gear />
                </B>
              </div>
            )}
          </div>
          {snap && (
            <nav>
              <div className="wrap row">
                {pages.slice(0, 7).map((name, i) => {
                  const Icon = icons[i]
                  return (
                    <button key={name} className={page === i ? 'active' : ''} onClick={() => go(i)}>
                      <Icon />
                      {name}
                    </button>
                  )
                })}
              </div>
            </nav>
          )}
        </header>
      )}
      {events && (
        <Modal title="Tournaments" close={() => show(false)}>
          <form
            className="row mb-4"
            onSubmit={(ev) => {
              ev.preventDefault()
              const name = String(new FormData(ev.currentTarget).get('name')).trim()
              if (name) update('POST', fresh(name))
            }}
          >
            <input name="name" required maxLength={80} placeholder="Tournament name" />
            <B>
              <Plus />
              Create event
            </B>
          </form>
          {list.map((x) => (
            <B
              className="w-full my-1"
              variant="outline"
              key={x.id}
              onClick={async () => {
                try {
                  select(await api('/' + x.id))
                } catch (err) {
                  alert(err)
                }
              }}
            >
              {x.name}
              {x.id === snap?.id && <Check />}
            </B>
          ))}
        </Modal>
      )}
      {snap && (
        <Tournament
          key={snap.id}
          e={snap.data}
          page={page}
          go={go}
          save={(change) => update('PUT', { ...snap.data, ...change })}
          restore={(data) => update('POST', data)}
          remove={() => {
            if (confirm('Delete ' + snap.data.name + ' permanently?')) update('DELETE')
          }}
        />
      )}
    </div>
  )
}
const sides = ['r', 'b'] as const
function Editor({
  m,
  names,
  commit,
  close,
}: {
  m: Match
  names: Record<string, string>
  commit: (s?: Score) => void
  close: () => void
}) {
  const [s, set] = useState<Score>(m.score || { r: 0, b: 0, rb: 0, bb: 0 })
  return (
    <Modal title={'Qualification ' + m.id} close={close}>
      <form
        onSubmit={(ev) => {
          ev.preventDefault()
          if (!m.score || confirm('Replace this match result?')) commit(s)
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          {sides.map((k) => {
            const b = k === 'r' ? 'rb' : 'bb'
            return (
              <section key={k} className={'editor ' + k}>
                <h2>{names[m[k]]}</h2>
                <input
                  aria-label={k === 'r' ? 'Red score' : 'Blue score'}
                  required
                  type="number"
                  min={0}
                  max={999999}
                  placeholder="0"
                  defaultValue={m.score?.[k]}
                  onFocus={(ev) => ev.target.select()}
                  onChange={(ev) => set({ ...s, [k]: Number(ev.target.value) })}
                />
                {['Energized', 'Supercharged', 'Traversal'].map((n, i) => (
                  <label key={n}>
                    <input
                      type="checkbox"
                      checked={!!(s[b] & (1 << i))}
                      onChange={() => set({ ...s, [b]: s[b] ^ (1 << i) })}
                    />
                    {n}
                  </label>
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={s.ff === k}
                    onChange={() => set({ ...s, ff: s.ff === k ? undefined : k })}
                  />
                  Forfeit
                </label>
                <strong>{m.sur === m[k] ? 'Surrogate' : points(s, k) + ' RP'}</strong>
              </section>
            )
          })}
        </div>
        <div className="row mt-5">
          {m.score && (
            <B
              type="button"
              variant="destructive"
              onClick={() => {
                if (confirm('Clear the result and return this match to the queue?')) commit()
              }}
            >
              <RotateCcw />
              Undo / replay
            </B>
          )}
          <B className="ml-auto">
            Save score <Check />
          </B>
        </div>
      </form>
    </Modal>
  )
}
function csv(name: string, rows: unknown[][]) {
  const text = rows
    .map((row) =>
      row
        .map((v) => {
          const s = String(v ?? '')
          return '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
        })
        .join(','),
    )
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv' }))
  a.download = name + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
const cols = {
  rank: '#',
  name: 'Participant',
  div: 'Division',
  played: 'Played',
  w: 'W',
  l: 'L',
  t: 'T',
  rp: 'RP',
  rs: 'RS',
  avg: 'Avg',
  high: 'High',
  rate: 'Win %',
}
const keys = Object.keys(cols) as (keyof typeof cols)[]
function Tournament({
  e,
  page,
  go,
  save,
  restore,
  remove,
}: {
  e: EventData
  page: number
  go: (i: number) => void
  save: (patch: Partial<EventData>) => void
  restore: (e: EventData) => void
  remove: () => void
}) {
  const { rows, pool, a, index, candidates, po, soloId } = derive(e)
  const { players, stage, matches, divs } = e
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]))
  const [edit, setEdit] = useState<Match>(),
    [history, view] = useState<string>(),
    [filter, filterBy] = useState(-1),
    [q, search] = useState(''),
    [sort, order] = useState<keyof Row>('rank'),
    [dir, direction] = useState(1),
    [tick, time] = useState(0),
    [tab, switchTo] = useState('All')
  useEffect(() => {
    if (display) {
      const id = setInterval(() => time((t) => t + 1), 9000)
      return () => clearInterval(id)
    }
  }, [])
  const done = matches.filter((m) => m.score).length,
    total = matches.length,
    remaining = matches.filter((m) => !m.score)
  const progress = total ? Math.round((done / total) * 100) : 0
  const generate = () => {
    try {
      if (divs.some((_, i) => players.filter((p) => p.div === i).length < 2))
        throw Error('Register at least two players in each field or choose one division in Settings.')
      if (total && !confirm('Replace the schedule preview with a new draw?')) return
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]
      save({ matches: schedule(players, e.count, seed), seed })
    } catch (err) {
      alert((err as Error).message)
    }
  }
  function advance() {
    const note =
      stage === 0
        ? 'Lock registration and begin scoring?'
        : stage === 1
          ? 'Lock all qualification scores and seed captains from the master rankings?'
          : stage === 2
            ? 'Lock these rosters and start playoffs? ' +
              (pool.length % e.size === 2 && e.size === 3
                ? 'Confirm the final two-player alliance.'
                : pool.length < rows.length
                  ? 'Confirm withdrawal of ' + rows.at(-1)?.name + '.'
                  : soloId
                    ? names[soloId] + (e.soloForfeit ? ' will forfeit.' : ' will play solo.')
                    : '')
            : 'Lock playoff scores and reveal the champion?'
    if (confirm(note)) {
      save({ stage: stage + 1, invite: undefined })
      go([2, 4, 5, 6][stage])
    }
  }
  const action =
    stage === 0 ? (
      !total ? (
        <B onClick={generate}>
          Generate schedule <ArrowRight />
        </B>
      ) : (
        <B onClick={advance}>
          Start qualifications <ArrowRight />
        </B>
      )
    ) : stage === 1 && done === total ? (
      <B onClick={advance}>
        Finalize qualifications <ArrowRight />
      </B>
    ) : stage === 2 && index === -1 ? (
      <B onClick={advance}>
        Start playoffs <ArrowRight />
      </B>
    ) : stage === 3 && po.champion !== undefined ? (
      <B onClick={advance}>
        Finalize playoffs <Trophy />
      </B>
    ) : null
  function heading(i: number, extra?: ReactNode) {
    return (
      <div className="between heading">
        <div>
          <div className="eyebrow">
            {e.name} / {stages[stage]}
          </div>
          <h1>{pages[i]}</h1>
        </div>
        <div className="row">{extra}</div>
      </div>
    )
  }
  function empty(message: string) {
    return (
      <div className="panel empty">
        <Layers />
        <h2>{message}</h2>
        <p className="muted">Current stage · {stages[stage]}</p>
        {!display && (
          <B onClick={() => go([1, 2, 4, 5, 6][stage])}>
            Open {stages[stage]} <ArrowRight />
          </B>
        )}
      </div>
    )
  }
  const field = (d: number) => <span className={'field d' + d}>{divs[d]}</span>
  function player(m: Match, k: 'r' | 'b') {
    return (
      <span className={'player ' + k}>
        {names[m[k]]}
        {m.sur === m[k] && <sup> SUR</sup>}
        {m.score?.ff === k && ' (FF)'}
      </span>
    )
  }
  function duel(m: Match) {
    return (
      <div className="duel">
        {player(m, 'r')}
        <strong>{m.score ? m.score.r + ' : ' + m.score.b : 'VS'}</strong>
        {player(m, 'b')}
      </div>
    )
  }
  function queue(d: number) {
    const all = matches.filter((m) => m.div === d),
      pending = all.filter((m) => !m.score),
      m = pending[0]
    return (
      <div className="panel queue" key={d}>
        <div className="between pad">
          <div className="row">
            <span className={'square d' + d}>
              <Target />
            </span>
            <div>
              <h2>{divs[d]}</h2>
              <small>FIELD {d + 1}</small>
            </div>
          </div>
          <small>
            {all.length - pending.length} / {all.length} complete
          </small>
        </div>
        {m ? (
          <>
            <div className="board">
              <div className="eyebrow">
                <Radio /> QUALIFICATION {m.id.slice(1)}
              </div>
              {duel(m)}
              {!display && stage === 1 && (
                <B variant="outline" onClick={() => setEdit(m)}>
                  Enter score <ChevronRight />
                </B>
              )}
            </div>
            <div className="pad">
              {pending.slice(1, 4).map((x) => (
                <div className="next" key={x.id}>
                  <small>{x.id}</small>
                  {duel(x)}
                </div>
              ))}
              {pending.length === 1 && <small>Last match on this field</small>}
            </div>
          </>
        ) : (
          <div className="pad">
            <div className="row mb-3">
              <Check />
              Field complete
            </div>
            {all.slice(-3).map((x) => (
              <div className="next" key={x.id}>
                <small>{x.id}</small>
                {duel(x)}
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }
  const val = (p: Row, k: keyof Row) =>
    k === 'div'
      ? divs[p.div]
      : k === 'rs'
        ? p.rs.toFixed(2)
        : k === 'avg'
          ? p.avg.toFixed(1)
          : k === 'rate'
            ? p.rate.toFixed(0) + '%'
            : p[k]
  function ranks(compact = false) {
    const subset = rows
      .filter((p) => compact || display || filter === -1 || p.div === filter)
      .map((p, i) => ({ ...p, rank: i + 1 }))
      .filter((p) => compact || display || p.name.toLowerCase().includes(q.toLowerCase()))
    if (!compact && !display)
      subset.sort(
        (x, y) =>
          dir *
          (typeof x[sort] === 'number'
            ? Number(x[sort]) - Number(y[sort])
            : String(x[sort]).localeCompare(String(y[sort]))),
      )
    const shown = compact ? keys.filter((k) => ['rank', 'name', 'rs', 'rp'].includes(k)) : keys
    const start = display ? (Math.floor(tick / 2) % Math.ceil(rows.length / 8)) * 8 : 0
    return (
      <div className="panel ranks">
        {compact ? (
          <div className="between pad">
            <h2 className="row">
              <ListOrdered />
              Live rankings
            </h2>
            {!display && (
              <B variant="ghost" onClick={() => go(3)}>
                View all <ArrowRight />
              </B>
            )}
          </div>
        ) : (
          !display && (
            <div className="between pad">
              <div className="row">
                <Search />
                <input
                  placeholder="Find participant"
                  value={q}
                  onChange={(ev) => search(ev.target.value)}
                />
                <select
                  aria-label="Rank division"
                  value={filter}
                  onChange={(ev) => filterBy(+ev.target.value)}
                >
                  <option value={-1}>Master rankings</option>
                  {divs.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <B
                variant="outline"
                onClick={() =>
                  csv('rankings', [
                    keys.map((k) => cols[k]),
                    ...subset.map((p) => keys.map((k) => val(p, k))),
                  ])
                }
              >
                <Download />
                CSV
              </B>
            </div>
          )
        )}
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {shown.map((k) => (
                  <th key={k}>
                    {compact || display ? (
                      cols[k]
                    ) : (
                      <button
                        onClick={() => {
                          order(k)
                          direction(sort === k ? -dir : k === 'name' || k === 'rank' ? 1 : -1)
                        }}
                      >
                        {cols[k]}
                        {sort === k && <ArrowUpDown size={12} />}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {subset.slice(start, compact ? 7 : display ? start + 8 : undefined).map((p) => (
                <tr key={p.id}>
                  {shown.map((k) => (
                    <td key={k} className={k}>
                      {k === 'name' ? (
                        <button disabled={!!display} onClick={() => view(p.id)}>
                          <i className={'d' + p.div} />
                          {p.name}
                        </button>
                      ) : k === 'div' ? (
                        field(p.div)
                      ) : k === 'rank' ? (
                        <b className={'place n' + p.rank}>{p.rank}</b>
                      ) : (
                        val(p, k)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!subset.length && <div className="pad muted">No participants found</div>}
        </div>
      </div>
    )
  }
  const games = (list: Match[]) => (
    <div className="panel scroll">
      <table>
        <thead>
          <tr>
            <th>Match</th>
            <th>Field</th>
            <th>Red / Blue</th>
            <th>RP</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {list.map((m) => (
            <tr key={m.id}>
              <td>{m.id}</td>
              <td>{field(m.div)}</td>
              <td>{duel(m)}</td>
              <td>
                {m.score
                  ? sides.map((k) => (m[k] === m.sur ? '–' : points(m.score!, k))).join(' / ')
                  : '–'}
              </td>
              <td>
                {stage === 1 ? (
                  <B
                    variant={m.score ? 'outline' : 'default'}
                    onClick={() => {
                      view(undefined)
                      setEdit(m)
                    }}
                  >
                    {m.score ? 'Edit' : 'Score'}
                  </B>
                ) : m.score ? (
                  'Final'
                ) : (
                  'Queued'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
  const overview = (
    <>
      <section className="hero panel">
        <img src="/arena.svg" alt="" />
        <div className="relative">
          <div className="row">
            <span className="live">
              <i />
              {stage === 4 ? 'FINAL' : stage ? 'LIVE' : 'SETUP'}
            </span>
            <span className="eyebrow">FRSim / REBUILT 2026</span>
          </div>
          <h1>{e.name}</h1>
          <div className="row meta">
            <span>
              <Users />
              {players.length} players
            </span>
            <span>
              <Layers />
              {divs.length} divisions
            </span>
            <span>
              <Flag />
              {total} matches
            </span>
          </div>
          <B onClick={() => go([1, 2, 4, 5, 6][stage])}>
            {
              ['Register players', 'Open qualifications', 'Open draft', 'Open playoffs', 'View results'][
                stage
              ]
            }{' '}
            <ArrowRight />
          </B>
        </div>
      </section>
      <div className="panel stages">
        {stages.map((s, i) => (
          <div key={s} className={i === stage ? 'now' : i < stage ? 'past' : ''}>
            <b>{i < stage ? <Check /> : i + 1}</b>
            {s}
          </div>
        ))}
      </div>
      {stage <= 1 && total > 0 ? (
        <>
          <div className="between section">
            <h2 className="row">
              <Activity />
              Field queues
            </h2>
            <div className="row">
              <small>
                {done} of {total} matches
              </small>
              <progress value={done} max={total} />
              <b>{progress}%</b>
            </div>
          </div>
          <div className="overview">
            {divs.map((_, i) => queue(i))}
            {ranks(true)}
          </div>
        </>
      ) : null}
    </>
  )

  const qualifiers = (
    <>
      {heading(
        2,
        <>
          {stage === 0 && total > 0 && (
            <B variant="outline" onClick={generate}>
              <RotateCcw />
              Regenerate
            </B>
          )}
          {stage < 2 && action}
        </>,
      )}
      {total ? (
        <>
          {stage === 1 && remaining.length > 0 && (
            <div className="fields">{divs.map((_, i) => queue(i))}</div>
          )}
          <div className="between section">
            <h2>Match schedule</h2>
            <div className="row">
              <small>
                {done} / {total} complete · Seed {e.seed}
              </small>
              <select
                aria-label="Schedule filter"
                value={tab}
                onChange={(ev) => switchTo(ev.target.value)}
              >
                {['All', 'Upcoming', 'Completed', ...divs].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <B
                variant="outline"
                onClick={() =>
                  csv('matches', [
                    [
                      'Match',
                      'Division',
                      'Red',
                      'Blue',
                      'Red score',
                      'Blue score',
                      'Red RP',
                      'Blue RP',
                      'Surrogate',
                      'Forfeit',
                    ],
                    ...matches.map((m) => [
                      m.id,
                      divs[m.div],
                      names[m.r],
                      names[m.b],
                      m.score?.r,
                      m.score?.b,
                      ...sides.map((k) => (m.score && m[k] !== m.sur ? points(m.score, k) : '')),
                      names[m.sur || ''],
                      m.score?.ff,
                    ]),
                  ])
                }
              >
                <Download />
                CSV
              </B>
            </div>
          </div>
          {games(
            matches.filter(
              (m) =>
                tab === 'All' ||
                tab === divs[m.div] ||
                (tab === 'Upcoming' ? !m.score : tab === 'Completed' && !!m.score),
            ),
          )}
          <p className="muted my-4">SUR = surrogate appearance, excluded from rankings. FF = forfeit.</p>
        </>
      ) : (
        empty('Generate a schedule after registration')
      )}
    </>
  )
  function decide(accept: boolean) {
    if (e.invite) save({ actions: [...e.actions, { id: e.invite, accept }], invite: undefined })
  }
  const active = stage === 2 && !display
  const last = e.actions.at(-1)
  const selection =
    stage < 2 ? (
      empty('Finalize qualifications to seed the draft')
    ) : (
      <>
        {soloId && (
          <div className="panel between pad mb-4">
            <div>
              <div className="eyebrow">Solo alliance</div>
              <h2>{names[soloId]} {e.soloForfeit ? 'has forfeited' : 'will play solo'}</h2>
            </div>
            {active && (
              <B
                variant={e.soloForfeit ? 'outline' : 'destructive'}
                onClick={() => {
                  if (e.soloForfeit) save({ soloForfeit: undefined })
                  else if (confirm(`Withdraw ${names[soloId]} from playoffs? All other rosters and qualification results will stay unchanged.`))
                    save({ soloForfeit: soloId })
                }}
              >
                {e.soloForfeit ? 'Restore solo alliance' : 'Forfeit solo alliance'}
              </B>
            )}
          </div>
        )}
        {active && !last && rows.length % e.size === 1 && (
          <div className="panel between pad mb-4">
            <p>
              One seat remains.{' '}
              {e.solo
                ? 'The final alliance will play solo.'
                : names[rows.at(-1)!.id] + ' will withdraw.'}
            </p>
            <select
              aria-label="Solo or withdrawal"
              disabled={!!last || !!e.invite}
              value={Number(e.solo)}
              onChange={(ev) => {
                if (confirm('Change the alliance distribution?')) save({ solo: !!+ev.target.value })
              }}
            >
              <option value="1">Solo participation</option>
              <option value="0">Forfeit last seed</option>
            </select>
          </div>
        )}
        <div className="panel pad between mb-4">
          <div>
            <div className="eyebrow">
              {index === -1
                ? 'Rosters complete'
                : a[index].members.length === 1
                  ? 'Round 1 / Ascending'
                  : 'Round 2 / Reverse'}
            </div>
            <h2>
              {index === -1
                ? a.length + ' alliances'
                : names[a[index].members[0]] +
                  (e.invite ? ' invites ' + names[e.invite] : ' is on the clock')}
            </h2>
            {last && (
              <small>
                {names[last.id]} {last.accept ? 'accepted' : 'declined'} the last invitation
              </small>
            )}
          </div>
          {active && last && (
            <B
              variant="outline"
              onClick={() => {
                if (confirm(e.soloForfeit ? 'Undo the last invitation and restore the solo player?' : 'Undo the last invitation?'))
                  save({ actions: e.actions.slice(0, -1), soloForfeit: undefined })
              }}
            >
              <RotateCcw />
              Undo
            </B>
          )}
        </div>
        <div className="fields">
          <div>
            {a.map((team, i) => (
              <div key={i} className={'panel pad mb-3 ' + (index === i ? 'current' : '')}>
                <div className="between">
                  <h2>
                    #{i + 1} · {team.name}
                  </h2>
                  {active && (
                    <B
                      variant="ghost"
                      onClick={() => {
                        const name = prompt('Alliance name', team.name)?.trim()
                        if (name && name.length <= 80 && !a.some((t) => t.name === name))
                          save({ titles: { ...e.titles, [i]: name } })
                        else if (name && name !== team.name)
                          alert('Use a unique name up to 80 characters.')
                      }}
                    >
                      Rename
                    </B>
                  )}
                </div>
                <div className="roster">
                  {Array.from({ length: team.cap }, (_, j) => (
                    <div key={j}>
                      <small>{j ? 'Pick ' + j : 'Captain'}</small>
                      <br />
                      {names[team.members[j]] || 'Open'}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div>
            {index >= 0 ? (
              <>
                <h2 className="mb-3">Eligible players</h2>
                {candidates.map((p) => (
                  <div key={p.id} className="panel pad mb-2 between">
                    <div>
                      <b>
                        #{p.rank} · {p.name}
                      </b>{' '}
                      {a.some((t) => t.members[0] === p.id) && field(p.div)}
                      <p className="muted">
                        {p.rs.toFixed(2)} RS · {p.avg.toFixed(1)} avg · {p.w}-{p.l}-{p.t}
                      </p>
                    </div>
                    {active && <B onClick={() => save({ invite: p.id })}>Invite</B>}
                  </div>
                ))}
                {active && e.actions.some((x) => !x.accept) && (
                  <B
                    variant="outline"
                    onClick={() => {
                      if (confirm('Return declined candidates to the pool?'))
                        save({ actions: e.actions.filter((x) => x.accept) })
                    }}
                  >
                    Reconsider declined invitations
                  </B>
                )}
              </>
            ) : (
              ranks(true)
            )}
          </div>
        </div>
        {active && e.invite && (
          <Modal title={'Invite ' + names[e.invite]} close={() => save({ invite: undefined })}>
            <p>
              {a[index].name} invites {names[e.invite]} to join.
            </p>
            <div className="row mt-5">
              <B onClick={() => decide(true)}>Accept</B>
              <B variant="outline" onClick={() => decide(false)}>
                Decline
              </B>
            </div>
          </Modal>
        )}
      </>
    )
  const playoffs =
    stage >= 3 ? (
      <Bracket
        a={a}
        results={e.results}
        names={names}
        save={
          stage === 3 && !display
            ? (results) =>
                save({
                  results,
                  latest: Object.keys(results).find((id) => e.results[id] !== results[id]),
                })
            : undefined
        }
      />
    ) : (
      empty('Complete alliance selection to unlock playoffs')
    )
  const champ = po.champion === undefined ? undefined : a[po.champion]
  const attempts = po.games.flatMap((g) =>
    g.history.map((s, i) => [
      g.id,
      g.lane,
      i + 1,
      a[g.r!].name,
      s.r,
      s.b,
      a[g.b!].name,
      s.r === s.b ? 'Replay' : a[g.winner!]?.name,
    ]),
  )
  const columns = ['Game', 'Bracket', 'Attempt', 'Red', 'Red score', 'Blue score', 'Blue', 'Outcome']
  const summary =
    stage === 4 && champ ? (
      <>
        <div className="panel reveal">
          <Trophy />
          <div className="eyebrow">2026 / Tournament champions</div>
          <h1>{champ.name}</h1>
          <h2>{champ.members.map((id) => names[id]).join(' · ')}</h2>
        </div>
        <div className="panel scroll mt-5">
          <table>
            <thead>
              <tr>
                <th>Place</th>
                <th>Alliance</th>
                <th>Members</th>
              </tr>
            </thead>
            <tbody>
              {po.placements.map((n, i) => (
                <tr key={n}>
                  <td>{i === 1 ? '2 · Runners-up' : i + 1}</td>
                  <td>{a[n].name}</td>
                  <td>{a[n].members.map((id) => names[id]).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!display && (
          <>
            <div className="section between">
              <h2>Playoff history</h2>
              <B variant="outline" onClick={() => csv('playoffs', [columns, ...attempts])}>
                <Download />
                Playoff CSV
              </B>
            </div>
            {playoffs}
            {attempts.length > 0 && (
              <details className="panel mt-4">
                <summary className="pad cursor-pointer">
                  All scores and replays ({attempts.length})
                </summary>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {columns.map((c) => (
                          <th key={c}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {attempts.map((row, i) => (
                        <tr key={i}>
                          {row.map((v, j) => (
                            <td key={j}>{v}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
            <h2 className="section">Qualification statistics</h2>
            {ranks()}
          </>
        )}
      </>
    ) : (
      empty('Championship results will appear after playoffs')
    )
  if (display) {
    const latest =
      matches.find((m) => m.id === e.latest && m.score) || matches.filter((m) => m.score).at(-1)
    const g =
      po.games.find((g) => g.id === e.latest && g.history.length) ||
      po.games.filter((x) => x.history.length).at(-1)
    const board = (r: string, b: string, s: { r: number; b: number }, title: string) => (
      <div className="broadcast">
        <h2>{title}</h2>
        <div className="fields">
          <div>
            {r}
            <b>{s.r}</b>
          </div>
          <div>
            {b}
            <b>{s.b}</b>
          </div>
        </div>
      </div>
    )
    return (
      <main className="aud">
        <div className="between mb-6">
          {logo}
          <h2>
            {e.name} / {stages[stage]}
          </h2>
          <B
            variant="ghost"
            aria-label="Fullscreen"
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen()
            }
          >
            <Maximize2 />
          </B>
        </div>
        {stage === 0 ? (
          <div className="reveal">
            <h1>{e.name}</h1>Registration open
          </div>
        ) : stage === 1 ? (
          tick % 2 ? (
            ranks()
          ) : (
            <>
              {latest &&
                board(
                  names[latest.r],
                  names[latest.b],
                  latest.score!,
                  latest.id + ' · ' + divs[latest.div],
                )}
              <div className="fields">{divs.map((_, i) => queue(i))}</div>
            </>
          )
        ) : stage === 2 ? (
          selection
        ) : stage === 3 ? (
          tick % 2 && g ? (
            board(a[g.r!].name, a[g.b!].name, g.history.at(-1)!, g.lane + ' / ' + g.id)
          ) : (
            playoffs
          )
        ) : (
          summary
        )}
      </main>
    )
  }
  const setupProps = { e, save, restore, remove }
  return (
    <main className="wrap">
      {page === 0 && (
        <>
          {overview}
          {!stage && empty('Start by registering players')}
          {stage === 1 && !remaining.length && <div className="mt-4">{action}</div>}
          {stage === 2 && selection}
          {stage === 3 && playoffs}
          {stage === 4 && summary}
        </>
      )}
      {page === 1 && (
        <>
          {heading(
            1,
            !stage && (
              <B onClick={() => go(2)}>
                Qualifications <ArrowRight />
              </B>
            ),
          )}
          <Participants {...setupProps} />
        </>
      )}
      {page === 2 && qualifiers}
      {page === 3 && (
        <>
          {heading(3)}
          {ranks()}
        </>
      )}
      {page === 4 && (
        <>
          {heading(4, stage === 2 && action)}
          {selection}
        </>
      )}
      {page === 5 && (
        <>
          {heading(5, stage === 3 && action)}
          {playoffs}
        </>
      )}
      {page === 6 && (
        <>
          {heading(
            6,
            stage === 4 && (
              <B
                variant="outline"
                onClick={() =>
                  csv('placements', [
                    ['Place', 'Alliance', 'Members'],
                    ...po.placements.map((n, i) => [
                      i + 1,
                      a[n].name,
                      a[n].members.map((id) => names[id]).join(', '),
                    ]),
                  ])
                }
              >
                <Download />
                Placements CSV
              </B>
            ),
          )}
          {summary}
        </>
      )}
      {page === 7 && (
        <>
          {heading(7)}
          <Settings {...setupProps} />
        </>
      )}
      {edit && (
        <Editor
          m={edit}
          names={names}
          close={() => setEdit(undefined)}
          commit={(score) => {
            save({
              latest: score ? edit.id : undefined,
              matches: matches.map((m) => (m.id === edit.id ? { ...m, score } : m)),
            })
            setEdit(undefined)
          }}
        />
      )}
      {history && (
        <Modal title={names[history] + ' / Match history'} close={() => view(undefined)}>
          {games(matches.filter((m) => m.r === history || m.b === history))}
        </Modal>
      )}
      <footer>
        FieldOps · Independent FRSim event software · Not affiliated with or endorsed by FIRST
      </footer>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
