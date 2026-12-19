import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FILE_OF, type Files } from '../../editor/dataset';
import { Field } from '../../editor/Field';
import { FloorPreview } from '../../editor/Preview';
import { currentData } from '../helpers';

function allFiles(): Files {
  const d = currentData();
  const files: Files = Object.fromEntries(Object.entries(FILE_OF).map(([part, file]) => [file, d[part as keyof typeof FILE_OF]]));
  for (const [name, floor] of Object.entries(d.floors)) files[`${name}.json`] = floor;
  return files;
}

describe('the floor preview', () => {
  it('draws a generated floor of the dungeon, with the rooms it used', () => {
    const files = allFiles();
    const html = renderToStaticMarkup(<FloorPreview dungeon={currentData().dungeons[0]} files={files} />);
    expect(html).toContain('class="hex t-start"');
    expect(html).toContain('class="hex t-stairs"');
    expect(html).toContain('class="hex t-door"');
    expect(html).toMatch(/→/);
  });

  it('shows the fixed floor a dungeon names', () => {
    const html = renderToStaticMarkup(<FloorPreview dungeon={currentData().dungeons[1]} files={allFiles()} />);
    expect(html).toContain('A fixed floor: floor1.json.');
  });

  it('says why a floor cannot be generated', () => {
    const dungeon = currentData().dungeons[0];
    dungeon.floors[0].shapes = [];
    expect(renderToStaticMarkup(<FloorPreview dungeon={dungeon} files={allFiles()} />)).toContain('has no room shapes to use');
  });

  it('draws room shapes as hexes', () => {
    const files = allFiles();
    const prep = (files['rooms.json'] as { prep?: boolean }[]).find((r) => r.prep);
    const html = renderToStaticMarkup(<Field value={prep} onChange={() => {}} path={[]} ctx={{ file: 'rooms.json', files }} />);
    expect(html).toContain('class="hex t-reward"');
    expect(html).toContain('class="hex t-door"');
  });
});
