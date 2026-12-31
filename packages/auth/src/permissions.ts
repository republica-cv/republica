import type { Role } from '@republica/validation';

/**
 * Catálogo de permissões (especificação §26). Formato `recurso:ação`.
 * Fonte única: a API verifica-as; os clientes só as usam para mostrar/esconder UI.
 */
export const PERMISSIONS = {
  // Próprio utilizador
  'self:read': 'Ver o próprio perfil, sessões e dispositivos',
  'self:update': 'Editar o próprio perfil e preferências',
  'self:sessions': 'Terminar as próprias sessões e remover dispositivos',

  // Conteúdo
  'proposal:create': 'Criar propostas (em rascunho)',
  'proposal:edit': 'Editar propostas de outros autores',
  'proposal:publish': 'Publicar propostas e mudar o seu estado',
  'proposal:archive': 'Arquivar propostas',
  'proposal:read_unpublished': 'Ver rascunhos e propostas em revisão',
  'post:create': 'Criar notícias e artigos',
  'post:edit': 'Editar notícias e artigos',
  'post:publish': 'Publicar notícias e artigos',
  'document:create': 'Carregar documentos',
  'document:edit': 'Editar documentos',
  'document:publish': 'Publicar documentos',

  // Participação e comunidade
  'comment:create': 'Comentar e denunciar comentários',
  'comment:moderate': 'Moderar comentários e denúncias',
  'poll:answer': 'Responder a sondagens',
  'poll:manage': 'Criar, publicar e fechar sondagens',
  'consultation:answer': 'Responder a consultas',
  'debate:create': 'Abrir debates na Ágora',
  'group:create': 'Criar grupos na Ágora',
  'consultation:manage': 'Criar, publicar e fechar consultas e ver o relatório',
  'event:register': 'Inscrever-se em eventos da agenda',
  'volunteer:join': 'Registar-se como voluntário e candidatar-se a oportunidades',
  'event:manage': 'Criar, publicar, editar e cancelar eventos e ver as inscrições',
  'data:manage': 'Gerir os indicadores do Observatório (sempre com fonte e metodologia)',
  'member:manage': 'Gerir adesões de membros',
  'volunteer:manage': 'Gerir voluntários e oportunidades',
  'territory:manage': 'Gerir núcleos locais e território',
  'organization:manage': 'Gerir o perfil e a equipa de uma organização (ADR-019)',
  'organization:verify':
    'Rever os pedidos das organizações: verificar, recusar, suspender (ADR-019)',

  // Administração
  'user:read': 'Ver utilizadores (dados mínimos)',
  'user:manage': 'Suspender e reativar utilizadores',
  'role:assign': 'Atribuir e retirar papéis',
  'audit:read': 'Consultar o registo de auditoria',
  'feature_flag:manage': 'Ligar e desligar funcionalidades',
  'analytics:read': 'Ver métricas agregadas',
  'finance:manage': 'Gerir a transparência financeira',

  // Votação vinculativa e identidade (docs/voting.md) — separação de funções
  'election:manage': 'Configurar eleições, congelar caderno, publicar resultados',
  'election:trustee': 'Guardar parte da chave e participar no apuramento',
  'identity:review': 'Rever verificações de identidade',
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

const SELF: Permission[] = ['self:read', 'self:update', 'self:sessions'];
/**
 * Participação de qualquer conta: comentar e denunciar (2.4), responder a sondagens (2.6) e
 * a consultas (2.7), abrir debates e criar grupos na Ágora global (2.8; os grupos deixaram
 * de ser só dos membros do movimento em 2026-12-29), inscrever-se em eventos (2.9) e ser
 * voluntário (2.10).
 */
const PARTICIPATION: Permission[] = [
  'comment:create',
  'poll:answer',
  'consultation:answer',
  'debate:create',
  'group:create',
  'event:register',
  'volunteer:join',
];
const CONTENT_EDITORIAL: Permission[] = [
  'proposal:create',
  'proposal:edit',
  'proposal:publish',
  'proposal:archive',
  'proposal:read_unpublished',
  'post:create',
  'post:edit',
  'post:publish',
  'document:create',
  'document:edit',
  'document:publish',
  'poll:manage',
  'consultation:manage',
  // Eventos (2.9): só a equipa cria a agenda.
  'event:manage',
  // Observatório (3.1): editores e analistas publicam indicadores.
  'data:manage',
];

/**
 * Funções eleitorais e de identidade NUNCA são herdadas pela administração:
 * nenhum admin consegue sozinho mexer num caderno eleitoral, apurar ou validar identidades.
 */
const SEPARATED_DUTIES: Permission[] = ['election:manage', 'election:trustee', 'identity:review'];
const ADMINISTRATION = ALL_PERMISSIONS.filter((p) => !SEPARATED_DUTIES.includes(p));

/** Permissões de cada papel. Um utilizador acumula as permissões de todos os seus papéis. */
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  SUPER_ADMIN: ADMINISTRATION,
  ADMIN: ADMINISTRATION.filter((p) => p !== 'role:assign'),
  EDITOR: [...SELF, ...PARTICIPATION, ...CONTENT_EDITORIAL],
  MODERATOR: [...SELF, ...PARTICIPATION, 'comment:moderate', 'user:read'],
  ANALYST: [...SELF, ...PARTICIPATION, 'analytics:read', 'data:manage'],
  FINANCE: [...SELF, ...PARTICIPATION, 'finance:manage'],
  REGIONAL_ADMIN: [
    ...SELF,
    ...PARTICIPATION,
    'proposal:create',
    'proposal:edit',
    'proposal:read_unpublished',
    'member:manage',
    'volunteer:manage',
    'territory:manage',
  ],
  LOCAL_COORDINATOR: [
    ...SELF,
    ...PARTICIPATION,
    'proposal:create',
    'member:manage',
    'volunteer:manage',
  ],
  VOLUNTEER: [...SELF, ...PARTICIPATION],
  // Qualquer membro cria grupos na Ágora (2.8, decisão do fundador).
  MEMBER: [...SELF, ...PARTICIPATION, 'proposal:create'],
  USER: [...SELF, ...PARTICIPATION],
  ELECTION_COMMISSION: [...SELF, ...PARTICIPATION, 'election:manage'],
  ELECTION_TRUSTEE: [...SELF, ...PARTICIPATION, 'election:trustee'],
  IDENTITY_REVIEWER: [...SELF, ...PARTICIPATION, 'identity:review'],
  // Direção de uma organização: perfil, equipa, adesões e, como os editores, as sondagens, as
  // consultas (3B.7), os eventos e o conteúdo (propostas, notícias e documentos, 3B.8) e, com
  // a tesouraria, as contas (3B.9). Só conta com âmbito de organização (um papel sem
  // organização é da plataforma, ADR-019).
  ORG_ADMIN: [
    ...SELF,
    ...PARTICIPATION,
    ...CONTENT_EDITORIAL.filter((p) => p !== 'data:manage'),
    'organization:manage',
    'member:manage',
    'finance:manage',
  ],
};

/** Papéis cujas permissões são limitadas a uma ilha ou concelho (user_roles.scope_*). */
export const SCOPED_ROLES: readonly Role[] = ['REGIONAL_ADMIN', 'LOCAL_COORDINATOR'];

/**
 * Dentro de uma organização, a coordenação de uma ilha ou de um concelho só trata das
 * propostas desse território (3B.8c-4, decisão do fundador): os filiados continuam com a
 * direção, e o voluntariado e os núcleos ainda são da plataforma. A coordenação de ilha
 * escreve, revê e edita; a de concelho escreve. Publicar é da direção e dos editores.
 */
export const ORGANIZATION_ROLE_PERMISSIONS: Readonly<Partial<Record<Role, readonly Permission[]>>> =
  {
    REGIONAL_ADMIN: [
      ...SELF,
      ...PARTICIPATION,
      'proposal:create',
      'proposal:edit',
      'proposal:read_unpublished',
    ],
    LOCAL_COORDINATOR: [...SELF, ...PARTICIPATION, 'proposal:create'],
  };

/** As permissões de um papel: as da organização, quando é de uma e a tem, senão as gerais. */
export const permissionsOfGrant = (grant: {
  role: Role;
  scopeOrganizationId?: string | null;
}): readonly Permission[] =>
  (grant.scopeOrganizationId && ORGANIZATION_ROLE_PERMISSIONS[grant.role]) ||
  ROLE_PERMISSIONS[grant.role];
