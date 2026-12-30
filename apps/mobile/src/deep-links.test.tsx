import { APP_LINK_PREFIXES } from '@republica/deep-links';
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { Platform, Share } from 'react-native';
import { redirectSystemPath } from '@/app/+native-intent';
import { ShareButton } from '@/components/share';
import { renderWithIntl } from '@/test-utils';
import links from '../app-links.json';

jest.mock('@/lib/config', () => ({
  config: { apiUrl: 'http://api.test', webUrl: 'https://republica.cv' },
}));

/** Ligações partilháveis no telemóvel (entrega 2.11). */
describe('ligações no telemóvel', () => {
  const open = (path: string) => redirectSystemPath({ path, initial: true });

  it('o site oficial e o esquema da app abrem o ecrã certo', () => {
    expect(open('https://republica.cv/organizacoes/libertario/agenda/encontro')).toBe(
      '/agora/eventos/encontro',
    );
    expect(open('https://republica.cv/en/participar/voluntario/fotografia')).toBe(
      '/agora/voluntariado/fotografia',
    );
    expect(open('republica://propostas/agua')).toBe('/propostas/agua');
    // A ligação do site de um evento é a da Ágora (3B.8a): abre o mesmo ecrã.
    expect(open('https://republica.cv/agora/eventos/encontro')).toBe('/agora/eventos/encontro');
    // Já um caminho da app: segue como está.
    expect(open('republica://agora/voluntariado/fotografia')).toBe(
      'republica://agora/voluntariado/fotografia',
    );
    // Nosso, mas sem ecrã na app: abre o início.
    expect(open('https://republica.cv/media/noticias/x')).toBe('/');
  });

  it('o Android e o iOS abrem na app só os caminhos com ecrã próprio', () => {
    expect([...links.pathPrefixes].sort()).toEqual([...APP_LINK_PREFIXES].sort());
    expect(links.hosts).toEqual(['republica.cv', 'www.republica.cv']);
  });

  it('partilhar envia a ligação do site para a folha do sistema', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await renderWithIntl(
      <ShareButton target={{ kind: 'event', slug: 'encontro' }} title="Encontro" />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Partilhar' }));
    const [content] = share.mock.calls[0] ?? [];
    const text = Platform.OS === 'ios' ? content?.url : content?.message;
    expect(text).toContain('https://republica.cv/agora/eventos/encontro');
  });
});
