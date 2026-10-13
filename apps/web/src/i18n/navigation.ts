import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

/** Link e hooks que mantêm o idioma atual no URL. Usar sempre estes, nunca os do Next diretamente. */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
