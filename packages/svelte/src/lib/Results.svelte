<!--
  A survey's results, question by question: bars for choices, ranks and
  scales, a table for a grid, and for written answers only how many answered,
  unless the app passes the answers themselves (to the survey's owner).
-->
<script lang="ts">
  import { type Count, defs, type MatrixInput, type Option, type Question, type QuestionResult, questionsOf, type RankingInput, type Survey } from '@atpoll/lexicons'

  type Props = {
    survey: Survey
    results: { total: number; questions: QuestionResult[] }
    /** Written answers in words, by question ID: for the owner only. */
    written?: Record<string, string[]>
  }
  let { survey, results, written }: Props = $props()

  const byId = $derived(new Map(results.questions.map((r) => [r.question, r])))
  const questions = $derived(questionsOf(survey))
  const percent = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0)
  const labelOf = (list: Option[], id: string) => list.find((o) => o.id === id)?.label ?? id
  const METHOD: Record<string, string> = { irv: 'instant runoff', borda: 'Borda count', average: 'average rank' }

  function bars(q: Question, r: QuestionResult): { key: string; label: string; count: number }[] {
    const input = q.input as { options?: Option[] }
    const list: Count[] = r.options ?? r.values ?? []
    return list.map((c) => ({ key: c.key, label: input.options ? labelOf(input.options, c.key) : c.key, count: c.count }))
  }

  function average(r: QuestionResult): string {
    const total = (r.values ?? []).reduce((s, c) => s + c.count, 0)
    if (!total) return ''
    const sum = (r.values ?? []).reduce((s, c) => s + Number(c.key) * c.count, 0)
    return (sum / total).toFixed(1)
  }

  const cell = (r: QuestionResult, row: string, column: string) => r.cells?.find((c) => c.row === row && c.column === column)?.count ?? 0
</script>

<section class="results">
  <p class="total">{results.total} {results.total === 1 ? 'response' : 'responses'}</p>
  {#each questions as q (q.id)}
    {@const r = byId.get(q.id) ?? { question: q.id, answered: 0 }}
    <article>
      <h3>{q.prompt}</h3>
      <p class="answered">{r.answered} answered</p>
      {#if q.input.$type === defs('matrix')}
        {@const m = q.input as MatrixInput}
        <div class="scroll">
          <table>
            <thead><tr><th></th>{#each m.columns as c (c.id)}<th scope="col">{c.label}</th>{/each}</tr></thead>
            <tbody>
              {#each m.rows as row (row.id)}
                <tr>
                  <th scope="row">{row.label}</th>
                  {#each m.columns as c (c.id)}<td>{cell(r, row.id, c.id)}</td>{/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else if r.options || r.values}
        {#if q.input.$type === defs('ranking') && r.winner}
          {@const rank = q.input as RankingInput}
          <p class="winner">Top: <strong>{labelOf(rank.options, r.winner)}</strong>, by {METHOD[rank.tally ?? 'average'] ?? rank.tally}</p>
          <p class="note">Bars show first choices.</p>
        {/if}
        {#if q.input.$type === defs('scale') && average(r)}<p class="note">Average {average(r)}</p>{/if}
        <ul class="bars">
          {#each bars(q, r) as b (b.key)}
            <li style:--share="{percent(b.count, r.answered)}%" class:top={b.key === r.winner}>
              <span class="label">{b.label}</span>
              <span class="count">{b.count} · {percent(b.count, r.answered)}%</span>
            </li>
          {/each}
        </ul>
      {:else if written?.[q.id]?.length}
        <ul class="written">
          {#each written[q.id] as text, i (i)}<li>{text}</li>{/each}
        </ul>
      {/if}
    </article>
  {/each}
</section>

<style>
  .results {
    --brand-rgb: var(--c-brand-rgb, 47 111 222);
    --text: var(--c-text-primary, #111);
    --text-2: var(--c-text-secondary, #555);
    --text-3: var(--c-text-muted, #777);
    --border: var(--c-surface-border, #ddd);
    display: grid;
    gap: 1.25rem;
    color: var(--text);
  }
  .total { margin: 0; font-size: 14px; color: var(--text-2); }
  article { display: grid; gap: 0.375rem; }
  h3 { margin: 0; font-size: 15px; font-weight: 600; line-height: 1.35; }
  .answered, .note, .winner { margin: 0; font-size: 12px; color: var(--text-3); }
  .winner { font-size: 14px; color: var(--text-2); }
  .bars, .written { list-style: none; margin: 0.25rem 0 0; padding: 0; display: grid; gap: 0.375rem; }
  .bars li {
    position: relative;
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    font-size: 14px;
    overflow: hidden;
  }
  .bars li::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--share);
    background: rgb(var(--brand-rgb) / 0.16);
  }
  .bars li.top::before { background: rgb(var(--brand-rgb) / 0.28); }
  .label, .count { position: relative; }
  .count { color: var(--text-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .written li {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    font-size: 14px;
    white-space: pre-wrap;
  }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; font-size: 14px; }
  th, td { padding: 0.375rem 0.625rem; border-bottom: 1px solid var(--border); text-align: center; }
  th[scope='row'] { text-align: left; font-weight: 500; }
  thead th { font-weight: 500; color: var(--text-2); }
  td { font-variant-numeric: tabular-nums; }
</style>
