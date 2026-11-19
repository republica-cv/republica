import type { Me } from '@republica/validation';

/** Mostra a gestão de flags (a API volta a verificar a permissão em cada pedido). */
export const canManageFlags = (me: Me) => me.permissions.includes('feature_flag:manage');
