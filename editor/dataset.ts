import { dataProblems, type DataSet } from '../src/engine/checks';

/** The data files by name, such as "cards.json", as the editor and its server pass them around. */
export type Files = Record<string, unknown>;

/** Which data file each part of the data set is. Floors are every file named floor<number>.json. */
export const FILE_OF: Record<Exclude<keyof DataSet, 'floors'>, string> = {
  cards: 'cards.json', gear: 'gear.json', enemies: 'enemies.json', lootpools: 'lootpools.json',
  hero: 'hero.json', rules: 'rules.json', rewards: 'rewards.json', debug: 'debug.json', rooms: 'rooms.json', dungeons: 'dungeons.json',
};
export const isFloorFile = (name: string) => /^floor\d+\.json$/.test(name);
/** Names a data file may have, so a save can never write anywhere else. */
export const isDataFileName = (name: string) => /^[a-z0-9-]+\.json$/.test(name);

export function toDataSet(files: Files): DataSet {
  const parts = Object.fromEntries(Object.entries(FILE_OF).map(([part, file]) => [part, files[file]]));
  const floors = Object.fromEntries(Object.keys(files).filter(isFloorFile).map((f) => [f.replace(/\.json$/, ''), files[f]]));
  return { ...parts, floors } as DataSet;
}

/** Problems in the files, including any file missing altogether. */
export function fileProblems(files: Files): string[] {
  const missing = Object.values(FILE_OF).filter((f) => files[f] === undefined).map((f) => `${f} is missing.`);
  return missing.length ? missing : dataProblems(toDataSet(files));
}
