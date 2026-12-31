import { describe, expect, it } from 'vitest';
import {
  legacyPath,
  sectionPath,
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
      [
        { kind: 'proposal', slug: 'agua' },
        '/organizacoes/libertario/propostas/agua',
        '/propostas/agua',
        '/propostas/agua',
      ],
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
        '/agora/eventos/encontro',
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
      [
        { kind: 'news', slug: 'noticia' },
        '/organizacoes/libertario/media/noticias/noticia',
        null,
        null,
      ],
      [
        { kind: 'document', slug: 'estatutos' },
        '/organizacoes/libertario/documentos/estatutos',
        null,
        null,
      ],
    ];
    for (const [target, web, mobile, desktop] of cases) {
      expect(webPath(target)).toBe(web);
      expect(mobilePath(target)).toBe(mobile);
      expect(desktopPath(target)).toBe(desktop);
      // Ida e volta: o caminho da web volta a dar o mesmo conteúdo.
      expect(parseLink(web)).toEqual(target);
    }
    expect(shareUrl('https://republica.cv/', { kind: 'event', slug: 'encontro' })).toBe(
      'https://republica.cv/agora/eventos/encontro',
    );
    // As ligações de antes da 3B.8a (na agenda de uma organização) continuam a abrir.
    for (const old of [
      '/organizacoes/libertario/agenda/encontro',
      '/organizacoes/outra/agenda/encontro',
      '/agenda/encontro',
    ]) {
      expect(parseLink(old)).toEqual({ kind: 'event', slug: 'encontro' });
    }
    expect(parseLink('/organizacoes/outra/media/noticias/uma')).toEqual({
      kind: 'news',
      slug: 'uma',
    });
    expect(parseLink('/organizacoes/outra/membro/x')).toBeNull();
    // O conteúdo de outra organização fica na página dela (3B.8c); as apps abrem-no pelo slug.
    const owned: LinkTarget = { kind: 'proposal', slug: 'agua', organization: 'outra' };
    expect(webPath(owned)).toBe('/organizacoes/outra/propostas/agua');
    expect(mobilePath(owned)).toBe('/propostas/agua');
    expect(parseLink(webPath(owned))).toEqual({ kind: 'proposal', slug: 'agua' });
    expect(webPath({ kind: 'article', slug: 'a', organization: 'outra' })).toBe(
      '/organizacoes/outra/media/artigos/a',
    );
  });

  it('os endereços de antes da 3B.5c passam para dentro da organização n.º 1', () => {
    expect(legacyPath('/propostas')).toBe('/organizacoes/libertario/propostas');
    expect(legacyPath('/media/noticias/x')).toBe('/organizacoes/libertario/media/noticias/x');
    expect(legacyPath('/transparencia/entradas')).toBe(
      '/organizacoes/libertario/transparencia/entradas',
    );
    expect(legacyPath('/participar/membro')).toBe('/organizacoes/libertario/membro');
    expect(legacyPath('/movimento')).toBe('/organizacoes/libertario');
    // Nem tudo o que começa igual é antigo.
    expect(legacyPath('/mediacao')).toBeNull();
    expect(legacyPath('/movimento/x')).toBeNull();
    expect(legacyPath('/participar/voluntario')).toBeNull();
    expect(sectionPath('agenda', 'outra')).toBe('/organizacoes/outra/agenda');
    // As ligações já partilhadas continuam a dar o mesmo conteúdo.
    expect(parseLink('https://republica.cv/propostas/agua')).toEqual({
      kind: 'proposal',
      slug: 'agua',
    });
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
      '/agora/eventos',
      '/agora/grupos',
      '/dados',
      '/diaspora',
      '/organizacoes/libertario/agenda',
      '/organizacoes/libertario/propostas',
      '/participar/voluntario',
      '/propostas',
      '/territorio/nucleos',
    ]);
  });
});
