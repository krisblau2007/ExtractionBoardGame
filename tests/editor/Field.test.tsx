import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FILE_OF, type Files } from '../../editor/dataset';
import { Field } from '../../editor/Field';
import { defOf } from '../../editor/files';
import { currentData } from '../helpers';

/** Every data file, by file name, as the editor's server sends them. */
function allFiles(): Files {
  const d = currentData();
  const files: Files = Object.fromEntries(Object.entries(FILE_OF).map(([part, file]) => [file, d[part as keyof typeof FILE_OF]]));
  for (const [name, floor] of Object.entries(d.floors)) files[`${name}.json`] = floor;
  return files;
}

describe('the editor form', () => {
  it('shows every entry of every data file, with each of its fields', () => {
    const files = allFiles();
    for (const [file, data] of Object.entries(files)) {
      const layout = defOf(file).layout;
      const entries = layout === 'list' ? (data as unknown[]) : layout === 'map' ? Object.values(data as object) : [data];
      for (const entry of entries) {
        const html = renderToStaticMarkup(<Field value={entry} onChange={() => {}} path={[]} ctx={{ file, files }} />);
        for (const key of Object.keys(entry as object)) expect(html, `${file}: ${key}`).toContain(`>${key}<`);
      }
    }
  });

  it('offers the ids from other files as choices, and draws floor maps', () => {
    const files = allFiles();
    const hero = renderToStaticMarkup(<Field value={files['hero.json']} onChange={() => {}} path={[]} ctx={{ file: 'hero.json', files }} />);
    expect(hero).toContain('<option value="siphon-blade">');
    const floor = renderToStaticMarkup(<Field value={files['floor2.json']} onChange={() => {}} path={[]} ctx={{ file: 'floor2.json', files }} />);
    expect(floor).toContain('class="hex t-extraction"');
    expect(floor).toContain('class="hex t-enemy"');
  });
});
