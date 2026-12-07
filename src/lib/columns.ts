import { COLUMNS, type Column } from '../content/columns';
import { logProductEvent } from './productEvents';

export const COLUMN_PATH = '/advice';
export const columnPath = (c: Pick<Column, 'slug'>) => `${COLUMN_PATH}/${c.slug}`;
export const columnBySlug = (slug: string | undefined) => COLUMNS.find(c => c.slug === slug);
/** The column written by the business behind a /local profile. */
export const columnForProfile = (id: string) => COLUMNS.find(c => c.profileId === id);
/** Columns that sit next to a /safety topic. */
export const columnsForSafetyTopic = (slug: string) => COLUMNS.filter(c => c.safetyTopic === slug);

export function trackColumnLink(c: Column, link: string) {
  logProductEvent('column_link_click', { column: c.slug, link: link.slice(0, 32) });
}
