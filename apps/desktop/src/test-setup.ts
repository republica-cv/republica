// Testes: limpeza entre testes (Testing Library + jsdom) e APIs do navegador que o jsdom
// não tem (a paleta de comandos usa-as; a WebView real tem-nas).
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
