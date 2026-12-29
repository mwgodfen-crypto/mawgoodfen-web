/** A record returned by the marketplace functions. Readers never throw on a missing or null field. */
export type Row = Record<string, unknown>;

export const txt = (row: Row | null | undefined, key: string, fallback = ''): string =>
  typeof row?.[key] === 'string' ? (row[key] as string) : fallback;
export const num = (row: Row | null | undefined, key: string): number | null =>
  typeof row?.[key] === 'number' ? (row[key] as number) : null;
export const flag = (row: Row | null | undefined, key: string): boolean => row?.[key] === true;
export const list = (row: Row | null | undefined, key: string): Row[] => (Array.isArray(row?.[key]) ? (row[key] as Row[]) : []);
export const strings = (row: Row | null | undefined, key: string): string[] =>
  Array.isArray(row?.[key]) ? (row[key] as unknown[]).filter((v): v is string => typeof v === 'string') : [];
export const child = (row: Row | null | undefined, key: string): Row | null =>
  row?.[key] && typeof row[key] === 'object' && !Array.isArray(row[key]) ? (row[key] as Row) : null;
export const when = (row: Row | null | undefined, key: string): Date | null => {
  const value = txt(row, key);
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};
export const id = (row: Row | null | undefined): string => txt(row, 'id');
export const photos = (row: Row | null | undefined): string[] => strings(row, 'photos');
