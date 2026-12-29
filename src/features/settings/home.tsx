'use client';
import { Fragment, useState } from 'react';
import { useFormat, useSession } from '@/app/providers';
import { Page } from '@/components/shell';
import { Empty, Group, Input, RowLink } from '@/components/ui';
import { controls, type Destination, destinations } from './list';

/** Folds Arabic spelling variants together so a search finds a setting however it is typed. */
const fold = (text: string) =>
  text.toLowerCase().replace(/[\u0640\u064B-\u065F\u0670]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

function Highlight({ text, terms }: { text: string; terms: string[] }) {
  const characters = [...text];
  const folded: number[] = [];
  let flat = '';
  characters.forEach((character, i) => { const part = fold(character); flat += part; folded.push(...Array<number>(part.length).fill(i)); });
  const marked = new Set<number>();
  for (const term of terms)
    for (let at = flat.indexOf(term); at >= 0; at = flat.indexOf(term, at + term.length))
      for (let i = folded[at]!; i <= folded[at + term.length - 1]!; i++) marked.add(i);
  const runs: { text: string; on: boolean }[] = [];
  characters.forEach((character, i) => { const last = runs.at(-1); if (last && last.on === marked.has(i)) last.text += character; else runs.push({ text: character, on: marked.has(i) }); });
  return runs.map((run, i) => run.on ? <mark key={i} className="bg-transparent font-bold text-primary">{run.text}</mark> : <Fragment key={i}>{run.text}</Fragment>);
}

export function SettingsHome() {
  const { t } = useFormat();
  const { active } = useSession();
  const [query, setQuery] = useState('');
  const terms = fold(query.trim()).split(/[\s\p{P}]+/u).filter(Boolean);
  const of = (path: string) => destinations.find((d) => d.path === path)!;
  const results = terms.length === 0 ? [] : [
    ...destinations.map((d) => ({ d, id: '', ar: d.ar, en: d.en, words: `${d.ar} ${d.en} ${d.arSummary} ${d.enSummary}` })),
    ...controls.filter(([, id]) => id !== 'refresh-profile' || active).map(([path, id, ar, en]) => ({ d: of(path), id, ar, en, words: `${ar} ${en}` })),
  ].filter((item) => terms.every((term) => fold(item.words).includes(term)));
  const group = (title: string, items: Destination[]) => (
    <Group title={title}>{items.map((d) => <RowLink key={d.path} icon={d.icon} title={t(d.ar, d.en)} subtitle={t(d.arSummary, d.enSummary)} href={d.path} />)}</Group>
  );
  return (
    <Page title={t('الإعدادات', 'Settings')}>
      <div className="lg:max-w-md"><Input type="search" icon="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ابحث في الإعدادات', 'Search settings')} aria-label={t('ابحث في الإعدادات', 'Search settings')} /></div>
      <div className="mt-6" aria-live="polite">
        {terms.length === 0 ? (
          <div className="stagger grid items-start gap-6 md:grid-cols-2">
            {group(t('الحساب والأمان', 'Account & safety'), destinations.slice(0, 4))}
            {group(t('التخصيص', 'Personalization'), destinations.slice(4, 7))}
            {group(t('الاكتشاف والتسوق', 'Discovery & shopping'), destinations.slice(7, 10))}
            {group(t('الموقع والدعم', 'Website & support'), destinations.slice(10))}
          </div>
        ) : results.length === 0 ? (
          <Empty icon="searchOff" title={t('مفيش نتائج', 'No settings found')}>{t('جرّب اسم إعداد مختلف.', 'Try another setting name.')}</Empty>
        ) : (
          <Group title={t('نتائج البحث', 'Search results')}>
            {results.map(({ d, id, ar, en }) => <RowLink key={d.path + id} icon={d.icon} title={<Highlight text={t(ar, en)} terms={terms} />} subtitle={id ? t(d.ar, d.en) : t(d.arSummary, d.enSummary)} href={id ? `${d.path}?setting=${id}` : d.path} />)}
          </Group>
        )}
      </div>
    </Page>
  );
}
