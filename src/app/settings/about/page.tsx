import { AboutSettings, type Licence } from '@/features/settings/help';
import lock from '../../../../package-lock.json';

/** Everything the website is built from and ships with, read from the installed versions. */
const licences: Licence[] = [
  { name: 'IBM Plex Sans Arabic', version: '', licence: 'OFL-1.1' },
  { name: 'Inter', version: '', licence: 'OFL-1.1' },
  { name: 'CupertinoIcons', version: '', licence: 'MIT' },
  ...Object.entries(lock.packages as Record<string, { version?: string; license?: string; dev?: boolean; optional?: boolean; devOptional?: boolean }>)
    .filter(([path, item]) => path && !item.dev && !item.devOptional && !item.optional)
    .map(([path, item]) => ({ name: path.slice(path.lastIndexOf('node_modules/') + 13), version: item.version ?? '', licence: item.license ?? '' })),
].filter((item, i, all) => all.findIndex((other) => other.name === item.name) === i).sort((a, b) => a.name.localeCompare(b.name));
export default function Page() { return <AboutSettings licences={licences} />; }
