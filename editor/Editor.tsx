import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dungeon } from '../src/engine/generate';
import { fileProblems, isFloorFile, type Files } from './dataset';
import { Field, type Ctx } from './Field';
import { defOf, FILES, floorFiles, freshFloor, type FileDef } from './files';
import { formatJson } from './format';
import { FloorPreview } from './Preview';

/** What is selected: a file, and for a list its entry's index, or for a map its entry's name. */
interface Sel { file: string; entry?: number | string }

type Entry = { id?: string; name?: string; kind?: string };

/** The selection is kept in the address, so a reload (as after saving) comes back to it. */
const readHash = (): Sel => {
  const p = new URLSearchParams(location.hash.slice(1));
  const entry = p.get('entry');
  return { file: p.get('file') ?? 'cards.json', entry: entry === null ? undefined : /^\d+$/.test(entry) ? Number(entry) : entry };
};
const writeHash = (s: Sel) => {
  const p = new URLSearchParams({ file: s.file, ...(s.entry !== undefined ? { entry: String(s.entry) } : {}) });
  history.replaceState(null, '', `#${p}`);
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function call(url: string, body?: unknown) {
  const res = await fetch(url, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Data-Editor': '1' }, body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error ?? `The server answered ${res.status}.`), { problems: data.problems as string[] | undefined });
  return data;
}

/** The file and entry a problem is about, from how the checks word it, if it can tell. */
function locate(problem: string, files: Files): Sel | null {
  const id = (file: string, re: RegExp) => {
    const m = problem.match(re);
    if (!m) return null;
    const i = (files[file] as Entry[]).findIndex((e) => e.id === m[1]);
    return { file, entry: i >= 0 ? i : undefined };
  };
  const named = problem.match(/^Pool "([^"]+)"/);
  const floor = problem.match(/^Floor "([^"]+)"/);
  return id('cards.json', /^Card "([^"]+)"/) ?? id('gear.json', /^Item "([^"]+)"/) ?? id('enemies.json', /^Enemy "([^"]+)"/)
    ?? id('rooms.json', /^Room "([^"]+)"/) ?? id('dungeons.json', /^Dungeon "([^"]+)"/)
    ?? (named ? { file: 'lootpools.json', entry: named[1] } : null)
    ?? (floor ? { file: `${floor[1]}.json` } : null)
    ?? (/^(cards|gear|enemies|lootpools|rules|debug|rewards|rooms|dungeons)\.json/.test(problem) ? { file: problem.split(' ')[0] } : null)
    ?? (/hero/i.test(problem) ? { file: 'hero.json' } : null)
    ?? (/^Rarity|modifier deck/i.test(problem) ? { file: 'rules.json' } : null)
    ?? (/shop|reward chest/i.test(problem) ? { file: 'rewards.json' } : null);
}

export function Editor() {
  const [saved, setSaved] = useState<Files | null>(null);
  const [files, setFiles] = useState<Files>({});
  const [sel, setSelState] = useState<Sel>(readHash);
  const [raw, setRaw] = useState(false);
  const [filter, setFilter] = useState('');
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(() => {
    const done = sessionStorage.getItem('editor-saved');
    sessionStorage.removeItem('editor-saved');
    return done ? { text: `Saved ${done}.` } : null;
  });
  const [loadError, setLoadError] = useState('');

  const setSel = (s: Sel) => { setSelState(s); writeHash(s); setRaw(false); };

  useEffect(() => {
    call('/__editor/data').then((d) => { setSaved(d.files); setFiles(d.files); }).catch((e) => setLoadError(e.message));
  }, []);

  const problems = useMemo(() => (saved ? fileProblems(files) : []), [files, saved]);
  const changed = useMemo(() => (saved ? Object.keys(files).filter((f) => !same(files[f], saved[f])) : []), [files, saved]);
  const removed = useMemo(() => (saved ? Object.keys(saved).filter((f) => !(f in files)) : []), [files, saved]);
  const dirty = changed.length + removed.length > 0;

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useCallback(async () => {
    if (!dirty || problems.length) return;
    try {
      await call('/__editor/save', { files: Object.fromEntries(changed.map((f) => [f, files[f]])), remove: removed });
      const names = [...changed, ...removed.map((f) => `${f} (deleted)`)].join(', ');
      // The game reloads when its files change, and so may this page: the note survives it.
      sessionStorage.setItem('editor-saved', names);
      setSaved(files);
      setNote({ text: `Saved ${names}.` });
    } catch (e) {
      const err = e as Error & { problems?: string[] };
      setNote({ text: `${err.message}${err.problems ? ` ${err.problems.join(' ')}` : ''}`, bad: true });
    }
  }, [dirty, problems, changed, removed, files]);

  useEffect(() => {
    const keys = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); } };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, [save]);

  if (loadError) return <div className="editor-message">Could not load the data files: {loadError}. The editor only works while <code>npm run dev</code> runs.</div>;
  if (!saved) return <div className="editor-message">Loading…</div>;

  const def = defOf(sel.file);
  const data = files[sel.file];
  const setFile = (file: string, v: unknown) => setFiles((f) => ({ ...f, [file]: v }));
  const ctx: Ctx = { file: sel.file, files };
  const floors = floorFiles(files);

  return (
    <div className="editor">
      <header>
        <h1>Data editor</h1>
        <span className={problems.length ? 'status bad' : 'status good'}>{problems.length ? `${problems.length} problem${problems.length > 1 ? 's' : ''}` : 'No problems'}</span>
        <span className="status">{dirty ? `Unsaved: ${[...changed, ...removed].join(', ')}` : 'Everything is saved'}</span>
        {note && <span className={note.bad ? 'note bad' : 'note'} onClick={() => setNote(null)}>{note.text}</span>}
        <button disabled={!dirty} onClick={() => { if (confirm('Throw away every unsaved change?')) setFiles(saved); }}>Undo all changes</button>
        <button className="primary" disabled={!dirty || problems.length > 0} title={problems.length ? 'Fix the problems first.' : 'Ctrl+S'} onClick={save}>Save</button>
      </header>

      <nav>
        {FILES.map((f) => <NavItem key={f.file} def={f} sel={sel} changed={changed} onSelect={setSel} />)}
        <h2>Fixed floors</h2>
        {floors.map((f) => <NavItem key={f} def={defOf(f)} label={`${f.replace('.json', '')}: ${(files[f] as { name?: string }).name ?? ''}`} sel={sel} changed={changed} onSelect={setSel} />)}
        <button className="add" onClick={() => {
          const name = `floor${floors.length ? Math.max(...floors.map((f) => Number(f.replace(/\D/g, '')))) + 1 : 1}.json`;
          setFile(name, freshFloor(files));
          setSel({ file: name });
        }}>+ Add a floor</button>
      </nav>

      {(def.layout === 'list' || def.layout === 'map') && (
        <Entries def={def} data={data} sel={sel} filter={filter} setFilter={setFilter} files={files}
          onSelect={(entry) => setSel({ file: sel.file, entry })} onChange={(v, entry) => { setFile(sel.file, v); setSel({ file: sel.file, entry }); }} />
      )}

      <main>
        <p className="about">{def.about}</p>
        <Form def={def} data={data} sel={sel} raw={raw} setRaw={setRaw} ctx={ctx}
          onChange={(v) => setFile(sel.file, v)}
          onRename={(name) => {
            const map = data as Record<string, unknown>;
            if (name in map) return alert(`There is already an entry named "${name}".`);
            // Same place in the file, new name.
            setFile(sel.file, Object.fromEntries(Object.entries(map).map(([k, v]) => [k === sel.entry ? name : k, v])));
            setSel({ file: sel.file, entry: name });
          }}
          onDeleteFloor={() => { if (!confirm(`Delete ${sel.file}?`)) return; const { [sel.file]: _, ...rest } = files; setFiles(rest); setSel({ file: 'cards.json' }); }} />
        {problems.length > 0 && (
          <section className="problems">
            <h2>Problems ({problems.length}). Saving waits until they are fixed.</h2>
            <ul>
              {problems.map((p, i) => {
                const at = locate(p, files);
                return <li key={i}>{at ? <a href="#" onClick={(e) => { e.preventDefault(); setSel(at); }}>{p}</a> : p}</li>;
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}

function NavItem({ def, label, sel, changed, onSelect }: { def: FileDef; label?: string; sel: Sel; changed: string[]; onSelect: (s: Sel) => void }) {
  return (
    <button className={`nav-item${sel.file === def.file ? ' on' : ''}`} onClick={() => onSelect({ file: def.file, entry: def.layout === 'list' ? 0 : undefined })}>
      {label ?? def.label}{changed.includes(def.file) && <span className="dot" title="Unsaved changes">●</span>}
    </button>
  );
}

/** The entries of a list or map file, with add, copy, delete and reorder. */
function Entries({ def, data, sel, filter, setFilter, files, onSelect, onChange }: {
  def: FileDef; data: unknown; sel: Sel; filter: string; setFilter: (s: string) => void; files: Files;
  onSelect: (entry: number | string) => void; onChange: (v: unknown, entry: number | string | undefined) => void;
}) {
  const isList = def.layout === 'list';
  const list = isList ? (data as Entry[]) : [];
  const map = !isList ? (data as Record<string, unknown>) : {};
  const items: { key: number | string; title: string; sub: string }[] = isList
    ? list.map((e, i) => ({ key: i, title: e.name ?? e.id ?? `#${i + 1}`, sub: [e.id, e.kind].filter(Boolean).join(' · ') }))
    : Object.keys(map).map((k) => ({ key: k, title: k, sub: '' }));
  const shown = items.filter((it) => `${it.title} ${it.sub}`.toLowerCase().includes(filter.toLowerCase()));

  /** An id not taken yet: "new-card", then "new-card-2" and so on. */
  const freeId = (base: string, taken: string[]) => { let id = base; for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`; return id; };

  const add = (copy: boolean) => {
    if (isList) {
      const source = copy ? list[sel.entry as number] : def.fresh!(files);
      if (!source) return;
      const e = structuredClone(source) as Entry;
      e.id = freeId(copy ? `${e.id}-copy` : e.id!, list.map((x) => x.id!));
      if (copy && e.name) e.name = `${e.name} (copy)`;
      const at = copy ? (sel.entry as number) + 1 : list.length;
      onChange([...list.slice(0, at), e, ...list.slice(at)], at);
    } else {
      const name = prompt('Name of the new entry:', freeId(copy ? `${sel.entry}-copy` : 'new-pool', Object.keys(map)));
      if (!name || name in map) return;
      const value = copy ? map[sel.entry as string] : def.fresh!(files);
      if (value === undefined) return;
      onChange({ ...map, [name]: structuredClone(value) }, name);
    }
  };
  const remove = () => {
    if (sel.entry === undefined) return;
    const name = isList ? (list[sel.entry as number]?.id ?? '') : String(sel.entry);
    if (!confirm(`Delete "${name}"?`)) return;
    if (isList) onChange(list.filter((_, i) => i !== sel.entry), Math.max(0, (sel.entry as number) - 1));
    else { const { [sel.entry as string]: _, ...rest } = map; onChange(rest, Object.keys(rest)[0]); }
  };
  const move = (by: number) => {
    const i = sel.entry as number;
    if (i + by < 0 || i + by >= list.length) return;
    const out = [...list];
    [out[i], out[i + by]] = [out[i + by], out[i]];
    onChange(out, i + by);
  };

  return (
    <aside className="entries">
      <input type="search" placeholder={`Find in ${def.label.toLowerCase()}…`} value={filter} onChange={(e) => setFilter(e.target.value)} />
      <div className="entry-buttons">
        <button onClick={() => add(false)}>+ New</button>
        <button disabled={sel.entry === undefined} onClick={() => add(true)}>Copy</button>
        <button disabled={sel.entry === undefined} onClick={remove}>Delete</button>
        {isList && <button className="icon" title="Move up" onClick={() => move(-1)}>↑</button>}
        {isList && <button className="icon" title="Move down" onClick={() => move(1)}>↓</button>}
      </div>
      <ul>
        {shown.map((it) => (
          <li key={it.key}>
            <button className={sel.entry === it.key ? 'on' : ''} onClick={() => onSelect(it.key)}>
              <span>{it.title}</span>{it.sub && <small>{it.sub}</small>}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** The selected entry (or whole file) as a form, or as raw JSON. */
function Form({ def, data, sel, raw, setRaw, ctx, onChange, onRename, onDeleteFloor }: {
  def: FileDef; data: unknown; sel: Sel; raw: boolean; setRaw: (r: boolean) => void; ctx: Ctx;
  onChange: (v: unknown) => void; onRename: (name: string) => void; onDeleteFloor: () => void;
}) {
  let value: unknown = data;
  let setValue = onChange;
  if (def.layout === 'list') {
    const list = data as unknown[];
    value = list[sel.entry as number];
    setValue = (v) => onChange(list.map((x, i) => (i === sel.entry ? v : x)));
  } else if (def.layout === 'map') {
    const map = data as Record<string, unknown>;
    value = map[sel.entry as string];
    setValue = (v) => onChange({ ...map, [sel.entry as string]: v });
  }
  if (value === undefined) return <p className="empty">{def.layout === 'list' || def.layout === 'map' ? 'Choose an entry on the left, or add a new one.' : 'This file is missing.'}</p>;
  const title = def.layout === 'list' ? (value as Entry).name ?? (value as Entry).id : def.layout === 'map' ? String(sel.entry) : def.label;

  return (
    <div className="form">
      <div className="form-head">
        <h2>{title}</h2>
        {def.layout === 'map' && <RenameBox name={String(sel.entry)} onRename={onRename} />}
        <span className="tabs">
          <button className={raw ? '' : 'on'} onClick={() => setRaw(false)}>Form</button>
          <button className={raw ? 'on' : ''} onClick={() => setRaw(true)}>JSON</button>
        </span>
        {isFloorFile(sel.file) && <button onClick={onDeleteFloor}>Delete this floor</button>}
      </div>
      {raw ? <RawJson key={`${sel.file}:${sel.entry}`} value={value} onChange={setValue} />
        : <Field value={value} onChange={setValue} path={[]} ctx={ctx} />}
      {sel.file === 'dungeons.json' && <FloorPreview dungeon={value as Dungeon} files={ctx.files} />}
    </div>
  );
}

function RenameBox({ name, onRename }: { name: string; onRename: (n: string) => void }) {
  const [text, setText] = useState(name);
  useEffect(() => setText(name), [name]);
  return (
    <span className="rename">
      <input type="text" value={text} onChange={(e) => setText(e.target.value)} />
      <button disabled={!text.trim() || text === name} onClick={() => onRename(text.trim())}>Rename</button>
    </span>
  );
}

/** Anything the form cannot do, done by hand. Applied once it is valid JSON. */
function RawJson({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const [text, setText] = useState(() => formatJson(value));
  const [error, setError] = useState('');
  return (
    <div className="raw">
      <textarea spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="raw-buttons">
        <button onClick={() => { try { onChange(JSON.parse(text)); setError(''); } catch (e) { setError((e as Error).message); } }}>Apply</button>
        <button onClick={() => { setText(formatJson(value)); setError(''); }}>Reset</button>
        {error && <span className="bad">{error}</span>}
      </div>
    </div>
  );
}
