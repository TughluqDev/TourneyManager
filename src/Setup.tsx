import { useState } from 'react'
import { Download, Pencil, Shuffle, Trash2, Upload, UserPlus, Users } from 'lucide-react'
import { Button } from './button.tsx'
import { validate, type EventData } from './model.ts'

import './setup.css'

type Props = {
  e: EventData
  save: (changes: Partial<EventData>) => void
  restore: (data: EventData) => void
  remove: () => void
}

function update({ e, save }: Props, changes: Partial<EventData>, question?: string) {
  if (e.stage) return false
  const warning = [question, e.matches.length ? 'This clears the schedule preview. Continue?' : '']
    .filter(Boolean)
    .join('\n')
  if (warning && !confirm(warning)) return false
  save({ ...changes, matches: [], seed: 0 })
  return true
}

const lower = (s: string) => s.trim().toLowerCase()

function Format(props: Props) {
  const { e } = props
  const counts = e.divs.map((_, i) => e.players.filter((p) => p.div === i).length)
  const total = counts.reduce((sum, n) => sum + Math.ceil((n * e.count) / 2), 0)
  const alliances = Math.ceil(e.players.length / e.size)
  const [issue, setIssue] = useState('')
  return (
    <section className="panel su-box">
      <h2>Event format</h2>
      <fieldset disabled={!!e.stage} className="su-controls">
        <label>
          Divisions
          <select
            aria-label="Divisions"
            value={e.divs.length}
            onChange={(ev) => {
              const single = ev.target.value === '1'
              const second = lower(e.divs[0]) === 'science' ? 'Technology' : 'Science'
              update(
                props,
                {
                  divs: single ? [e.divs[0]] : [e.divs[0], second],
                  players: e.players.map((p, i) => ({ ...p, div: single ? 0 : i % 2 })),
                },
                e.players.length
                  ? single
                    ? 'Merge all players into one division?'
                    : 'Split the roster evenly between two divisions?'
                  : undefined,
              )
            }}
          >
            <option value={1}>1 division</option>
            <option value={2}>2 divisions</option>
          </select>
        </label>
        <label>
          Matches per player
          <input
            aria-label="Matches per player"
            type="number"
            min={1}
            max={100}
            required
            key={e.count}
            defaultValue={e.count}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') ev.currentTarget.blur()
            }}
            onBlur={(ev) => {
              const field = ev.currentTarget
              setIssue('')
              if (!field.validity.valid) setIssue('Use a whole match count between 1 and 100.')
              else if (field.valueAsNumber !== e.count && update(props, { count: field.valueAsNumber }))
                return
              field.value = String(e.count)
            }}
          />
        </label>
        <label>
          Alliance size
          <select
            aria-label="Alliance size"
            value={e.size}
            onChange={(ev) => update(props, { size: Number(ev.target.value) })}
          >
            <option value={2}>2 players</option>
            <option value={3}>3 players</option>
          </select>
        </label>
      </fieldset>
      {issue && <p role="alert">{issue}</p>}
      {e.divs.map((name, i) => (
        <div key={i} className="su-division">
          <span className="eyebrow">Field {i + 1}</span>
          <strong>{name}</strong>
          {!e.stage && (
            <Button
              variant="ghost"
              aria-label={'Rename ' + name}
              onClick={() => {
                const label = prompt('Division name', name)?.trim()
                if (!label || label === name) return
                if (label.length > 120 || e.divs.some((d, j) => j !== i && lower(label) === lower(d)))
                  return alert('Choose a unique division name of up to 120 characters.')
                update(props, { divs: e.divs.map((d, j) => (j === i ? label : d)) })
              }}
            >
              <Pencil size={14} />
            </Button>
          )}
          <span>{counts[i]} players</span>
        </div>
      ))}
      <div className="su-projection">
        <span>
          <strong>{total}</strong>Qualification matches
        </span>
        <span>
          <strong>{alliances}</strong>Alliances
        </span>
        <span>
          <strong>{alliances < 2 ? 0 : 2 * alliances - 1 + '–' + 2 * alliances}</strong>Playoff matches
        </span>
      </div>
      <p className="muted">
        {e.stage
          ? 'Event format is locked after setup.'
          : counts.some((n) => n < 2)
            ? 'Register at least two players per division to schedule matches.'
            : 'Estimate includes all players and excludes playoff replays.'}
      </p>
    </section>
  )
}

export function Participants(props: Props) {
  const { e } = props
  const [text, setText] = useState('')
  const [issue, setIssue] = useState('')
  const [filter, setFilter] = useState('')
  const [field, setField] = useState(-1)
  const visible = e.players.filter((p) => lower(p.name).includes(lower(filter)))
  function add() {
    const list = text
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const seen = new Set(e.players.map((p) => lower(p.name)))
    if (!list.length) return setIssue('Enter at least one name.')
    const players = [...e.players]
    const counts = e.divs.map((_, i) => players.filter((p) => p.div === i).length)
    for (const name of list) {
      if (name.length > 120) return setIssue('Player names must be 120 characters or fewer.')
      if (seen.has(lower(name))) return setIssue('Duplicate name · ' + name)
      seen.add(lower(name))
      const div = counts.indexOf(Math.min(...counts))
      players.push({ id: crypto.randomUUID(), name, div })
      counts[div]++
    }
    if (update(props, { players })) {
      setText('')
      setIssue('')
      setFilter('')
    }
  }
  return (
    <div className="su-grid">
      <div className="su-stack">
        {!e.stage && (
          <section className="panel su-box">
            <h2>Register players</h2>
            <textarea
              aria-label="Player names"
              rows={4}
              placeholder="Enter a name or paste a list, one player per line"
              value={text}
              onChange={(ev) => {
                setText(ev.target.value)
                setIssue('')
              }}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
                  ev.preventDefault()
                  add()
                }
              }}
            />
            {issue && <p role="alert">{issue}</p>}
            <div className="between">
              <span className="muted">Ctrl + Enter</span>
              <Button onClick={add}>
                <UserPlus size={16} />
                Add players
              </Button>
            </div>
          </section>
        )}
        <Format {...props} />
      </div>
      <section className="panel su-box">
        <div className="between">
          <h2>
            Roster <span className="muted">/ {e.players.length}</span>
          </h2>
          {!e.stage && e.divs.length === 2 && (
            <Button
              variant="outline"
              disabled={e.players.length < 2}
              onClick={() => {
                const players = [...e.players]
                for (let i = players.length - 1; i > 0; i--) {
                  const j = Math.floor(Math.random() * (i + 1))
                  ;[players[i], players[j]] = [players[j], players[i]]
                }
                update(props, { players: players.map((p, i) => ({ ...p, div: i % 2 })) })
              }}
            >
              <Shuffle size={15} />
              Shuffle divisions
            </Button>
          )}
        </div>
        <input
          type="search"
          value={filter}
          aria-label="Search roster"
          placeholder="Search roster"
          onChange={(ev) => setFilter(ev.target.value)}
        />
        {!visible.length && (
          <div className="su-empty muted">
            <Users size={30} />
            {e.players.length ? 'No matching players' : 'Add players to build your roster.'}
          </div>
        )}
        {e.divs.map((name, i) => {
          const group = visible.filter((p) => p.div === i)
          return (
            <div key={i}>
              <button
                className="su-header eyebrow"
                onClick={() => setField(field === i ? -1 : i)}
                aria-expanded={field !== i}
              >
                {name} / {group.length}
                <span>{field === i ? '+' : '−'}</span>
              </button>
              {field !== i &&
                group.map((p) => (
                  <div className="su-person" key={p.id}>
                    <strong>{p.name}</strong>
                    {!e.stage && (
                      <>
                        {e.divs.length > 1 && (
                          <select
                            value={i}
                            aria-label={'Division for ' + p.name}
                            onChange={(ev) =>
                              update(props, {
                                players: e.players.map((x) =>
                                  p === x ? { ...p, div: Number(ev.target.value) } : x,
                                ),
                              })
                            }
                          >
                            {e.divs.map((d, j) => (
                              <option value={j} key={j}>
                                {d}
                              </option>
                            ))}
                          </select>
                        )}
                        <Button
                          variant="ghost"
                          aria-label={'Rename ' + p.name}
                          onClick={() => {
                            const name = prompt('Player name', p.name)?.trim()
                            if (!name || name === p.name) return
                            if (
                              name.length > 120 ||
                              e.players.some((x) => x !== p && lower(x.name) === lower(name))
                            )
                              return alert('Choose a unique player name of up to 120 characters.')
                            update(props, {
                              players: e.players.map((x) => (x === p ? { ...p, name } : x)),
                            })
                          }}
                        >
                          <Pencil size={15} />
                        </Button>
                        <Button
                          variant="ghost"
                          aria-label={'Remove ' + p.name}
                          onClick={() =>
                            update(
                              props,
                              { players: e.players.filter((x) => x !== p) },
                              'Remove ' + p.name + ' from this event?',
                            )
                          }
                        >
                          <Trash2 size={15} />
                        </Button>
                      </>
                    )}
                  </div>
                ))}
            </div>
          )
        })}
      </section>
    </div>
  )
}

export function Settings(props: Props) {
  const { e, save, restore, remove } = props
  const [issue, setIssue] = useState('')
  return (
    <div className="su-grid">
      <div className="su-stack">
        <section className="panel su-box">
          <h2>Tournament name</h2>
          <form
            className="row"
            onSubmit={(ev) => {
              ev.preventDefault()
              const name = String(new FormData(ev.currentTarget).get('name')).trim()
              if (name) save({ name })
            }}
          >
            <input
              key={e.name}
              name="name"
              aria-label="Tournament name"
              defaultValue={e.name}
              required
              pattern=".*\S.*"
              maxLength={120}
            />
            <Button>Rename</Button>
          </form>
        </section>
        <Format {...props} />
      </div>
      <div className="su-stack">
        <section className="panel su-box">
          <h2>Tournament backup</h2>
          <p className="muted">
            Keep a copy of the roster, match scores, draft and bracket in a single JSON file.
          </p>
          <div className="row">
            <Button
              onClick={() => {
                const url = URL.createObjectURL(
                  new Blob([JSON.stringify(e, null, 2)], { type: 'application/json' }),
                )
                const link = document.createElement('a')
                link.download = e.name + '.json'
                link.href = url
                link.click()
                setTimeout(() => URL.revokeObjectURL(url), 1000)
              }}
            >
              <Download size={16} />
              Download JSON
            </Button>
            <Button variant="outline" onClick={() => document.getElementById('su-file')?.click()}>
              <Upload size={16} />
              Restore JSON
            </Button>
            <input
              id="su-file"
              type="file"
              hidden
              accept=".json"
              onChange={async (ev) => {
                const file = ev.currentTarget.files?.[0]
                ev.currentTarget.value = ''
                if (!file) return
                setIssue('')
                try {
                  const data = validate(JSON.parse(await file.text()))
                  if (confirm('Restore “' + data.name + '” from this backup?')) restore(data)
                } catch {
                  setIssue('Could not restore this file. Choose a valid FieldOps JSON backup.')
                }
              }}
            />
          </div>
          {issue && <p role="alert">{issue}</p>}
        </section>
        <section className="panel su-box">
          <h2>Delete tournament</h2>
          <p className="muted">
            Permanently remove this tournament and all its results from this device.
          </p>
          <div>
            <Button variant="destructive" onClick={remove}>
              <Trash2 size={16} />
              Delete tournament
            </Button>
          </div>
        </section>
      </div>
    </div>
  )
}
