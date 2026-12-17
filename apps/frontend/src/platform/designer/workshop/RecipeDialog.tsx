// The recipe picker: choose a ready-made pattern, answer two or three plain questions, add it in one undoable step.
import { useId, useMemo, useState } from 'react'
import { Dialog } from '../ui'
import { Answer, Answers, RECIPES, Recipe } from './recipes'
import { useWorkshop } from './ctx'

function RecipeForm({ recipe, onBack, onDone }: { recipe: Recipe; onBack: () => void; onDone: () => void }) {
  const ws = useWorkshop()
  const questions = useMemo(() => recipe.questions(ws.def), [recipe, ws.def])
  const [answers, setAnswers] = useState<Answers>(() => Object.fromEntries(questions.map(q => [q.id, q.default as Answer])))
  const [error, setError] = useState<string | null>(null)
  const base = useId()
  const set = (id: string, v: Answer): void => setAnswers(a => ({ ...a, [id]: v }))

  function submit(): void {
    const res = recipe.apply(ws.def, answers)
    if ('error' in res) { setError(res.error); return }
    ws.commit(recipe.title, () => res)
    onDone()
  }
  return (
    <>
      <p className="dz-hint">{recipe.summary}</p>
      <form className="dz-form" onSubmit={e => { e.preventDefault(); submit() }}>
        {questions.map(q => {
          const id = `${base}-${q.id}`
          if (q.kind === 'choice') return (
            <div key={q.id} className="dz-field">
              <label className="dz-label" htmlFor={id}>{q.label}</label>
              <select id={id} value={String(answers[q.id])} onChange={e => set(q.id, e.target.value)}>
                {q.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {q.hint && <p className="dz-hint">{q.hint}</p>}
            </div>
          )
          if (q.kind === 'number') return (
            <div key={q.id} className="dz-field">
              <label className="dz-label" htmlFor={id}>{q.label}</label>
              <input id={id} type="number" inputMode="numeric" min={q.min} max={q.max} value={String(answers[q.id])} onChange={e => set(q.id, e.target.value === '' ? '' : Math.trunc(Number(e.target.value)))} />
            </div>
          )
          if (q.kind === 'multi') {
            const cur = answers[q.id] as string[]
            return (
              <fieldset key={q.id} className="dz-field dz-fieldset">
                <legend className="dz-label">{q.label}</legend>
                {q.options.length === 0 && <p className="dz-hint">None yet.</p>}
                {q.options.map(o => (
                  <label key={o.value} className="dz-check">
                    <input type="checkbox" checked={cur.includes(o.value)} onChange={e => set(q.id, e.target.checked ? [...cur, o.value] : cur.filter(x => x !== o.value))} /> {o.label}
                  </label>
                ))}
                {q.hint && <p className="dz-hint">{q.hint}</p>}
              </fieldset>
            )
          }
          return (
            <div key={q.id} className="dz-field">
              <label className="dz-check"><input type="checkbox" checked={answers[q.id] === true} onChange={e => set(q.id, e.target.checked)} /> {q.label}</label>
              {q.hint && <p className="dz-hint">{q.hint}</p>}
            </div>
          )
        })}
        {error && <p className="dz-diag dz-diag-error" role="alert"><span aria-hidden="true">{'\u2716'} </span>Error: {error}</p>}
        <div className="dz-actions">
          <button type="button" className="btn btn-secondary dz-tap" onClick={onBack}>Back</button>
          <button type="submit" className="btn btn-primary dz-tap">Add it to my game</button>
        </div>
      </form>
    </>
  )
}

export function RecipeDialog({ initial, onClose }: { initial: string | null; onClose: () => void }) {
  const [chosen, setChosen] = useState<Recipe | null>(RECIPES.find(r => r.id === initial) ?? null)
  return (
    <Dialog title={chosen ? chosen.title : 'Add a ready-made pattern'} onClose={onClose}>
      {chosen ? <RecipeForm recipe={chosen} onBack={() => setChosen(null)} onDone={onClose} /> : (
        <>
          <p className="dz-hint">Each pattern adds what it needs in one step. You can undo it, and change anything afterwards.</p>
          <ul className="dz-recipes">
            {RECIPES.map(r => (
              <li key={r.id}>
                <button type="button" className="dz-recipe dz-tap" onClick={() => setChosen(r)}>
                  <span className="dz-recipe-title">{r.title}</span>
                  <span className="dz-recipe-sum">{r.summary}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="dz-actions"><button type="button" className="btn btn-secondary dz-tap" onClick={onClose}>Cancel</button></div>
        </>
      )}
    </Dialog>
  )
}
