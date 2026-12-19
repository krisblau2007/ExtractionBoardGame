import { type KeyboardEvent, useEffect, useState } from 'react';
import { MAP_THINGS } from '../src/engine/checks';
import { ROOM_LEGEND } from '../src/engine/generate';
import { isFloorFile, type Files } from './dataset';
import { FIELD_DEFAULTS, hintFor, type Hint } from './files';

export type Path = (string | number)[];
/** Which file is being edited, and every file, for dropdowns that list ids from other files. */
export interface Ctx { file: string; files: Files }
interface Props { value: unknown; onChange: (v: unknown) => void; path: Path; ctx: Ctx }

const isGroup = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Lists and groups get a block of their own under their label. */
const isBlock = (v: unknown) => typeof v === 'object' && v !== null;

/** Edits any value: text, number, yes/no, list or group, by what it holds now. */
export function Field({ value, onChange, path, ctx }: Props) {
  const hint = hintFor(ctx.file, path);
  if (value === null) return <span className="none">None</span>;
  if (Array.isArray(value)) return <ListField value={value} onChange={onChange} path={path} ctx={ctx} />;
  if (isGroup(value)) return <GroupField value={value} onChange={onChange} path={path} ctx={ctx} />;
  if (typeof value === 'boolean') return <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />;
  if (typeof value === 'number') return <NumberInput value={value} onChange={onChange} />;
  return <TextInput value={String(value)} onChange={onChange} hint={hint} ctx={ctx} />;
}

function NumberInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  // Kept as text while typing, so "0." or "-" can be typed on the way to a number.
  const [text, setText] = useState(String(value));
  useEffect(() => { if (Number(text) !== value) setText(String(value)); }, [value]);
  return (
    <input className="number" type="text" inputMode="decimal" value={text}
      onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() !== '' && Number.isFinite(n)) onChange(n); }} />
  );
}

function TextInput({ value, onChange, hint, ctx }: { value: string; onChange: (v: string) => void; hint: Hint; ctx: Ctx }) {
  const options = hint.options?.(ctx.files);
  if (options) {
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {!options.includes(value) && <option value={value}>{value === '' ? '(choose)' : `${value} (unknown)`}</option>}
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  if (hint.long || value.length > 60) return <textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} />;
  return <input type="text" value={value} onChange={(e) => onChange(e.target.value)} />;
}

function GroupField({ value, onChange, path, ctx }: Props & { value: Record<string, unknown> }) {
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  const remove = (k: string) => { const { [k]: _, ...rest } = value; onChange(rest); };
  const numbers = Object.values(value);
  const total = numbers.length > 1 && numbers.every((n) => typeof n === 'number') ? (numbers as number[]).reduce((a, b) => a + b, 0) : null;
  return (
    <div className="group">
      {Object.entries(value).map(([k, v]) => {
        const at = [...path, k];
        const hint = hintFor(ctx.file, at);
        const map = k === 'rows' && (isFloorFile(ctx.file) || ctx.file === 'rooms.json') && path.length === 0 && Array.isArray(v);
        return (
          <div key={k} className={`row${isBlock(v) || map ? ' block' : ''}`}>
            <label title={hint.help}>
              {k}{hint.help && <span className="help">?</span>}
              {hint.nullable && (
                <span className="nullable">
                  <input type="checkbox" checked={v === null} onChange={(e) => set(k, e.target.checked ? null : hint.fromNull ?? 0)} /> None
                </span>
              )}
            </label>
            <div className="control">
              {map ? <MapField rows={v as string[]} onChange={(rows) => set(k, rows)} legend={(value.legend as Record<string, string>) ?? ROOM_LEGEND} />
                : <Field value={v} onChange={(x) => set(k, x)} path={at} ctx={ctx} />}
            </div>
            <button className="icon" title={`Remove ${k}`} onClick={() => remove(k)}>×</button>
          </div>
        );
      })}
      {total !== null && <div className="total">Total: {+total.toFixed(4)}</div>}
      <AddField existing={Object.keys(value)} suggestions={hintFor(ctx.file, path).keys?.(ctx.files) ?? []} onAdd={(k, v) => set(k, v)} />
    </div>
  );
}

const TYPES: Record<string, () => unknown> = { Text: () => '', Number: () => 0, 'Yes/no': () => true, List: () => [], Group: () => ({}), None: () => null };

function AddField({ existing, suggestions, onAdd }: { existing: string[]; suggestions: readonly string[]; onAdd: (k: string, v: unknown) => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('Auto');
  const left = suggestions.filter((s) => !existing.includes(s));
  const add = () => {
    const k = name.trim();
    if (!k || existing.includes(k)) return;
    onAdd(k, type === 'Auto' ? structuredClone(FIELD_DEFAULTS[k] ?? '') : TYPES[type]());
    setName('');
  };
  // Our own suggestion list, drawn right under the box. The browser's own (a datalist) can open in the wrong place.
  const [open, setOpen] = useState(false);
  const [lit, setLit] = useState(0);
  const matches = left.filter((s) => s.toLowerCase().includes(name.trim().toLowerCase()));
  const pick = (s: string) => { setName(s); setOpen(false); };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setLit((i) => (matches.length ? (i + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length : 0));
    } else if (e.key === 'Enter') {
      if (open && matches[lit] && matches[lit] !== name) pick(matches[lit]);
      else add();
    } else if (e.key === 'Escape') setOpen(false);
  };
  return (
    <div className="add-field">
      <span className="combo">
        <input type="text" placeholder="Add a field…" value={name} role="combobox" aria-expanded={open && matches.length > 0}
          onChange={(e) => { setName(e.target.value); setOpen(true); setLit(0); }}
          onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={keys} />
        {open && matches.length > 0 && (
          <ul className="combo-list" role="listbox">
            {matches.map((s, i) => (
              // onMouseDown, so the choice lands before the box loses focus and closes the list.
              <li key={s} role="option" aria-selected={i === lit} className={i === lit ? 'lit' : ''}
                onMouseDown={(e) => { e.preventDefault(); pick(s); }} onMouseEnter={() => setLit(i)}>{s}</li>
            ))}
          </ul>
        )}
      </span>
      <select value={type} onChange={(e) => setType(e.target.value)} title="What the new field holds. Auto picks by its name.">
        {['Auto', ...Object.keys(TYPES)].map((t) => <option key={t}>{t}</option>)}
      </select>
      <button onClick={add} disabled={!name.trim() || existing.includes(name.trim())}>Add</button>
      {left.length > 0 && <span className="suggest">{left.map((s) => <button key={s} className="chip" onClick={() => onAdd(s, structuredClone(FIELD_DEFAULTS[s] ?? ''))}>+ {s}</button>)}</span>}
    </div>
  );
}

function ListField({ value, onChange, path, ctx }: Props & { value: unknown[] }) {
  const set = (i: number, v: unknown) => onChange(value.map((x, j) => (j === i ? v : x)));
  const move = (i: number, by: number) => {
    const out = [...value];
    [out[i], out[i + by]] = [out[i + by], out[i]];
    onChange(out);
  };
  const add = () => {
    const options = hintFor(ctx.file, [...path, 0]).options?.(ctx.files);
    const last = value.at(-1);
    onChange([...value, last !== undefined ? structuredClone(last) : options?.[0] ?? '']);
  };
  const plain = !value.some(isBlock);
  return (
    <div className={plain ? 'list plain' : 'list'}>
      {value.map((x, i) => (
        <div key={i} className="item">
          {!plain && <span className="index">{i + 1}</span>}
          <div className="control"><Field value={x} onChange={(v) => set(i, v)} path={[...path, i]} ctx={ctx} /></div>
          <span className="item-buttons">
            <button className="icon" title="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button className="icon" title="Move down" disabled={i === value.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button className="icon" title="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}>×</button>
          </span>
        </div>
      ))}
      <button className="add" onClick={add}>+ Add{value.length ? ' (a copy of the last)' : ''}</button>
    </div>
  );
}

/** A floor map or room shape: the rows as text, with a hex preview colored by what each symbol stands for. */
function MapField({ rows, onChange, legend }: { rows: string[]; onChange: (rows: string[]) => void; legend: Record<string, string> }) {
  return (
    <div className="map">
      <textarea className="rows" spellCheck={false} rows={rows.length + 1} value={rows.join('\n')} onChange={(e) => onChange(e.target.value.split('\n'))} />
      <HexPreview rows={rows} legend={legend} />
    </div>
  );
}

/** Map rows drawn as hexes, odd rows shifted half a hex right as in the game. */
export function HexPreview({ rows, legend }: { rows: string[]; legend: Record<string, string> }) {
  return (
    <div className="preview" aria-label="Map preview">
      {rows.map((row, r) => (
        <div key={r} className={r % 2 ? 'hexrow odd' : 'hexrow'}>
          {[...row].map((ch, c) => {
            const what = legend?.[ch];
            const kind = what === undefined ? 'unknown' : MAP_THINGS.includes(what) ? what : 'enemy';
            return <span key={c} className={`hex t-${kind}`} title={`${ch}: ${what ?? 'not in the legend'}`}>{what && !['floor', 'wall'].includes(what) ? ch : ''}</span>;
          })}
        </div>
      ))}
    </div>
  );
}
