import { useEffect, useRef, useState } from 'react'
import { Minus, Plus, Scan, Trophy, X } from 'lucide-react'
import { bracket, revise, type Game, type Results, type Points } from './bracket'
import type { Alliance } from './engine'
import './bracket.css'

type Props = {
  a: Alliance[]
  results: Results
  names: Record<string, string>
  save?: (results: Results) => void
}
type Position = { x: number; y: number }
const col = 244,
  row = 120,
  width = 202,
  height = 98

// Allocate each branch its own band of rows. Byes take no space.
function layout(games: Game[]) {
  const locations = new Map<string, Position>()
  const lanes: (Position & { label: string })[] = []
  const finals = games.filter((g) => g.lane === 'Final')
  let columns = 0,
    bottom = 0
  for (const lane of ['Upper', 'Lower']) {
    const group = games.filter((g) => g.lane === lane)
    const last = group.at(-1)
    if (!last) continue
    const rounds = [...new Set(group.map((g) => g.round))]
    columns = Math.max(columns, rounds.length)
    const nodes = new Map(group.map((g) => [g.id, g]))
    lanes.push({ label: lane + ' bracket', x: 18, y: bottom + 10 })
    bottom += 44
    function visit(g: Game): number {
      const ys: number[] = []
      for (const src of [g.red, g.blue]) {
        const child = nodes.get(src.from ?? '')
        if (child) ys.push(visit(child))
      }
      const y = ys.length ? (ys[0]! + ys.at(-1)!) / 2 : bottom
      if (!ys.length) bottom += row
      locations.set(g.id, { x: 18 + rounds.indexOf(g.round) * col, y })
      return y
    }
    visit(last)
  }
  const x = 18 + columns * col
  bottom = Math.max(bottom, 3 * row + 44)
  const top = (bottom - 3 * row + 44) / 2
  lanes.push({ label: 'Grand final', x, y: top - 34 })
  finals.forEach((g, i) => locations.set(g.id, { x, y: top + i * row }))
  return { locations, lanes, w: x + width + 18, h: bottom + 35, x, top }
}

function ScoreEditor({
  a,
  results,
  names,
  save,
  game,
  close,
}: Props & { game: Game; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const popup = ref.current!
    popup.showModal()
    popup.querySelector('input')?.select()
    return () => popup.close()
  }, [])
  function commit(points?: Points) {
    try {
      const { next, reset } = revise(a, results, game.id, points)
      if (!points || game.score) {
        const verb = points ? 'Replace the score for ' : 'Undo the latest score for '
        if (
          !confirm(
            verb +
              game.id +
              '?' +
              (reset.length ? '\nThis also clears results for ' + reset.join(', ') + '.' : ''),
          )
        )
          return
      }
      save?.(next)
      close()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <dialog className="po-dialog" ref={ref} onCancel={close} aria-label="Playoff score">
      <div className="po-title">
        {game.lane} · {game.id}
        <button aria-label="Close" onClick={close}>
          <X size={20} />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          commit({ r: Number(form.get('r')), b: Number(form.get('b')) })
        }}
      >
        <div className="po-entry">
          {(['r', 'b'] as const).map((side) => {
            const seed = game[side]!
            const team = a[seed]!
            return (
              <label key={side} className={'po-' + side}>
                <b>
                  {seed + 1} / {team.name}
                </b>
                <small>{team.members.map((id) => names[id]).join(' · ')}</small>
                <input
                  required
                  min="0"
                  max="999999"
                  type="number"
                  inputMode="numeric"
                  name={side}
                  aria-label={side === 'r' ? 'Red score' : 'Blue score'}
                  defaultValue={game.score?.[side]}
                />
              </label>
            )
          })}
        </div>
        {game.history.map((s, i) => (
          <p key={i}>
            Attempt {i + 1} · {s.r} – {s.b} {s.r === s.b && ' · Tie, replay required'}
          </p>
        ))}
        {error && <p role="alert">{error}</p>}
        <div className="po-actions">
          {game.history.length > 0 && (
            <button type="button" onClick={() => commit()}>
              Undo result
            </button>
          )}
          <button className="po-cta">Save score</button>
        </div>
      </form>
    </dialog>
  )
}

export default function Bracket(props: Props) {
  const { a, results, names, save } = props
  const { games, champion, wins } = bracket(a, results)
  const { locations, lanes, w, h, x, top } = layout(games)
  const [edit, setEdit] = useState<Game>()
  const [zoom, setZoom] = useState<number>()
  const box = useRef<HTMLDivElement>(null)
  const [space, setSpace] = useState(1024)
  const [available, setAvailable] = useState(720)
  useEffect(() => {
    const resize = () => {
      setSpace(box.current?.clientWidth ?? 1024)
      setAvailable(window.innerHeight * 0.74)
    }
    const observer = new ResizeObserver(resize)
    window.addEventListener('resize', resize)
    if (box.current) observer.observe(box.current)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [a.length])
  const fit = Math.min(1.6, space / w, available / h)
  const scale = zoom ?? (save ? Math.min(1, Math.max(0.68, space / w)) : fit)
  const ready = games.find((g) => !g.score && g.r !== undefined && g.b !== undefined)
  if (a.length < 2)
    return (
      <div className="po">
        <Trophy /> {a[0]?.name ?? 'Awaiting alliances'} {a.length === 1 && 'advances unopposed'}
      </div>
    )

  return (
    <div className="po">
      <div className="po-bar">
        {ready && (
          <strong>
            {ready.id} · {a[ready.r!]!.name} vs {a[ready.b!]!.name}
          </strong>
        )}
        {champion !== undefined && <strong>Champions · {a[champion]!.name}</strong>}
        {ready && save && (
          <button className="po-cta" onClick={() => setEdit(ready)}>
            Enter score
          </button>
        )}
        <div className="po-controls">
          <button aria-label="Zoom out" onClick={() => setZoom(Math.max(0.1, scale - 0.15))}>
            <Minus size={16} />
          </button>
          {Math.round(scale * 100)}%
          <button aria-label="Zoom in" onClick={() => setZoom(Math.min(2, scale + 0.15))}>
            <Plus size={16} />
          </button>
          <button aria-label="Fit bracket" onClick={() => setZoom(fit)}>
            <Scan size={16} />
          </button>
        </div>
      </div>
      <div className="po-scroll" ref={box}>
        <div style={{ width: w * scale, height: h * scale, overflow: 'hidden', margin: 'auto' }}>
          <div className="po-map" style={{ width: w, height: h, transform: 'scale(' + scale + ')' }}>
            <svg width={w} height={h} aria-hidden="true">
              {games.map((g) => {
                const target = locations.get(g.id)!
                if (g.lane === 'Final' && g.round > 1)
                  return (
                    <path
                      key={g.id}
                      className="po-lit"
                      d={`M${target.x + width / 2} ${target.y - row + height} V${target.y}`}
                    />
                  )
                return [g.red, g.blue].map((source, i) => {
                  if (!source.from || (source.loss && !(a.length === 2))) return null
                  const from = locations.get(source.from)!
                  const endY = target.y + (i ? 78 : 44)
                  return (
                    <path
                      key={g.id + i}
                      className={source.seed === undefined ? '' : 'po-lit'}
                      d={`M${from.x + width} ${from.y + height / 2} H${target.x - 21} V${endY} H${target.x}`}
                    />
                  )
                })
              })}
            </svg>
            {lanes.map((l) => (
              <div className="po-lane" key={l.label} style={{ left: l.x, top: l.y }}>
                {l.label}
              </div>
            ))}
            {games.map((g) => {
              const { x, y } = locations.get(g.id)!
              const playable = g.r !== undefined && g.b !== undefined
              const status = g.score
                ? 'Final'
                : g.history.length
                  ? 'Replay'
                  : playable
                    ? 'Ready'
                    : 'Pending'
              return (
                <button
                  type="button"
                  key={g.id}
                  style={{ left: x, top: y, width, height }}
                  className={'po-card ' + (g.score ? 'po-done' : playable ? 'po-ready' : '')}
                  disabled={!save || !playable}
                  onClick={() => setEdit(g)}
                >
                  <span className="po-meta">
                    {g.id} · {g.lane === 'Final' ? 'Game' : 'Round'} {g.round}
                    <em>{status}</em>
                  </span>
                  {(['r', 'b'] as const).map((side) => {
                    const seed = g[side],
                      source = side === 'r' ? g.red : g.blue
                    const team = seed === undefined ? undefined : a[seed]
                    return (
                      <span
                        key={side}
                        title={team && [team.name, ...team.members.map((id) => names[id])].join(' · ')}
                        className={
                          'po-team po-' +
                          side +
                          (seed !== undefined && seed === g.winner ? ' po-win' : '')
                        }
                      >
                        <b>{seed === undefined ? '–' : seed + 1}</b>
                        <span>{team?.name ?? (source.loss ? 'Loser ' : 'Winner ') + source.from}</span>
                        <strong>{g.score?.[side] ?? '–'}</strong>
                      </span>
                    )
                  })}
                </button>
              )
            })}
            <div
              className="po-series"
              style={{ left: x, top: top + row * games.filter((g) => g.lane === 'Final').length }}
            >
              <Trophy size={18} /> {champion !== undefined ? a[champion]!.name : 'Best of 3'} ·{' '}
              {wins.join(' – ')}
            </div>
          </div>
        </div>
      </div>
      {edit && <ScoreEditor {...props} game={edit} close={() => setEdit(undefined)} />}
    </div>
  )
}
