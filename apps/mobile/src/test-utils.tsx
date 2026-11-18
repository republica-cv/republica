import type { UiLocale } from '@republica/localization/locales';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { I18nProvider } from '@/i18n';

/** Renderiza com as traduções reais (pt-PT por defeito). Assíncrono, como o `render` (React 19). */
export function renderWithIntl(ui: ReactElement, locale: UiLocale = 'pt-PT') {
  return render(<I18nProvider locale={locale}>{ui}</I18nProvider>);
}
