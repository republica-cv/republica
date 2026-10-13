import { translationCoverage } from '../src/prepared.ts';

const c = translationCoverage('kea');
console.log(`Kriolu: ${c.translated}/${c.total} mensagens (${c.percent} %)`);
if (c.missing.length) console.log('Em falta (primeiras 20):', c.missing.slice(0, 20).join(', '));
