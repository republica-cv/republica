import { describe, expect, it } from 'vitest';
import {
  APP_LINK_PREFIXES,
  desktopPath,
  mobilePath,
  parseLink,
  shareUrl,
  webPath,
  type LinkTarget,
} from './index';

/** A mesma ligação abre o mesmo conteúdo na web, no telemóvel e no computador (2.11). */
describe('ligações partilháveis', () => {
  const id = '00000000-0000-4000-8000-000000000001';

  it('cada conteúdo tem um caminho na web; as apps abrem os que têm ecrã', () => {
    const cases: [LinkTarget, string, string | null, string | null][] = [
      [{ kind: 'proposal', slug: 'agua' }, '/propostas/agua', '/propostas/agua', '/propostas/agua'],
      [
        { kind: 'debate', slug: 'bairro' },
        '/agora/debates/bairro',
        '/agora/debates/bairro',
        '/debates/bairro',
      ],
      [
        { kind: 'group', slug: 'leitura' },
        '/agora/grupos/leitura',
        '/agora/grupos/leitura',
        '/grupos/leitura',
      ],
      [
        { kind: 'event', slug: 'encontro' },
        '/agenda/encontro',
        '/agora/eventos/encontro',
        '/agenda/encontro',
      ],
      [
        { kind: 'opportunity', slug: 'fotografia' },
        '/participar/voluntario/fotografia',
        '/agora/voluntariado/fotografia',
        '/voluntariado/fotografia',
      ],
      [
        { kind: 'consultation', id },
        `/agora/consultas/${id}`,
        `/agora/consultas/${id}`,
        `/consultas/${id}`,
      ],
      [
        { kind: 'indicator', slug: 'desemprego' },
        '/dados/desemprego',
        '/dados/desemprego',
        '/dados/desemprego',
      ],
      [
        { kind: 'chapter', slug: 'nucleo-da-praia' },
        '/territorio/nucleos/nucleo-da-praia',
        '/territorio/nucleos/nucleo-da-praia',
        '/territorio/nucleos/nucleo-da-praia',
      ],
      [
        { kind: 'community', slug: 'comunidade-em-portugal' },
        '/diaspora/comunidade-em-portugal',
        '/diaspora/comunidade-em-portugal',
        '/diaspora/comunidade-em-portugal',
      ],
      [{ kind: 'news', slug: 'noticia' }, '/media/noticias/noticia', null, null],
      [{ kind: 'document', slug: 'estatutos' }, '/documentos/estatutos', null, null],
    ];
    for (const [target, web, mobile, desktop] of cases) {
      expect(webPath(target)).toBe(web);
      expect(mobilePath(target)).toBe(mobile);
      expect(desktopPath(target)).toBe(desktop);
      // Ida e volta: o caminho da web volta a dar o mesmo conteúdo.
      expect(parseLink(web)).toEqual(target);
    }
    expect(shareUrl('https://republica.cv/', { kind: 'event', slug: 'encontro' })).toBe(
      'https://republica.cv/agenda/encontro',
    );
  });

  it('uma ilha ou um concelho do território não é um núcleo', () => {
    expect(parseLink('/territorio/santiago')).toBeNull();
    expect(parseLink('/territorio/santiago/praia')).toBeNull();
  });

  it('aceita o site oficial, o esquema da app e ignora idioma, pesquisa e âncora', () => {
    expect(parseLink('https://republica.cv/en/agenda/encontro?x=1#inscricao')).toEqual({
      kind: 'event',
      slug: 'encontro',
    });
    expect(parseLink('https://www.republica.cv/de/propostas/agua/')).toEqual({
      kind: 'proposal',
      slug: 'agua',
    });
    expect(parseLink('republica://agora/debates/bairro')).toEqual({
      kind: 'debate',
      slug: 'bairro',
    });
    expect(parseLink('http://localhost:3010/agenda/x', { hosts: ['localhost:3010'] })).toEqual({
      kind: 'event',
      slug: 'x',
    });
  });

  it('recusa outros domínios, http no site oficial, caminhos desconhecidos e ids inválidos', () => {
    expect(parseLink('https://exemplo.com/propostas/agua')).toBeNull();
    expect(parseLink('http://republica.cv/propostas/agua')).toBeNull();
    expect(parseLink('https://republica.cv/perfil')).toBeNull();
    expect(parseLink('/agora/consultas/nao-e-um-id')).toBeNull();
    expect(parseLink('/propostas/agua/extra')).toBeNull();
    expect(parseLink('/propostas/<script>')).toBeNull();
    expect(parseLink('javascript:alert(1)')).toBeNull();
  });

  it('as apps abrem só os caminhos com ecrã próprio', () => {
    expect([...APP_LINK_PREFIXES].sort()).toEqual([
      '/agenda',
      '/agora/consultas',
      '/agora/debates',
      '/agora/grupos',
      '/dados',
      '/diaspora',
      '/participar/voluntario',
      '/propostas',
      '/territorio/nucleos',
    ]);
  });
});
