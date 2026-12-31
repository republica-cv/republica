/**
 * Seed de desenvolvimento (especificação §49).
 *
 * - Dados de referência REAIS: papéis RBAC, ilhas e concelhos de Cabo Verde, feature flags.
 * - Dados DEMO: utilizadores, dispositivos, propostas, notícias, documentos, guardados, sync.
 *   Todos com `is_demo = true` e títulos começados por "[DEMO]". Nenhum representa uma
 *   posição oficial do movimento (CLAUDE.md: não inventar conteúdo político).
 *
 * Idempotente: pode correr várias vezes. Executar com `pnpm db:seed`.
 */
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { PERMISSIONS, ROLE_PERMISSIONS, type Permission } from '@republica/auth';
import {
  FIRST_ORGANIZATION_ID,
  ROLES,
  ROLES_REQUIRING_MFA,
  type Role,
} from '@republica/validation';
import { createPrismaClient } from '../src/client.ts';
import type { DocumentCategory, Platform, ProposalStatus } from '../src/generated/prisma/enums.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const connectionString = process.env.DIRECT_URL;
if (!connectionString) throw new Error('DIRECT_URL não definido (ver docs/supabase-setup.md).');

const db = createPrismaClient(connectionString);

const DEMO_NOTE =
  'Texto de demonstração para testar a interface. Não representa nenhuma posição oficial do movimento.';

// ───────────────────────── Referência: papéis ─────────────────────────

const ROLE_DESCRIPTIONS: Record<Role, string> = {
  SUPER_ADMIN: 'Administração total da plataforma',
  ADMIN: 'Administração da plataforma',
  EDITOR: 'Criação e publicação de conteúdos',
  MODERATOR: 'Moderação da Ágora e de comentários',
  ANALYST: 'Acesso a métricas e relatórios agregados',
  FINANCE: 'Gestão da transparência financeira',
  REGIONAL_ADMIN: 'Administração de uma ilha',
  LOCAL_COORDINATOR: 'Coordenação de um concelho ou núcleo local',
  VOLUNTEER: 'Voluntário',
  MEMBER: 'Membro do movimento',
  USER: 'Utilizador registado',
  ELECTION_COMMISSION: 'Comissão eleitoral (votação vinculativa)',
  ELECTION_TRUSTEE: 'Guardião de chave eleitoral',
  IDENTITY_REVIEWER: 'Revisão de verificações de identidade',
  ORG_ADMIN:
    'Direção de uma organização: perfil, equipa, adesões, sondagens, consultas e eventos (ADR-019)',
};

// ─────────────── Referência: ilhas e concelhos de Cabo Verde ───────────────
// 9 ilhas habitadas e 22 concelhos. Freguesias: a carregar de fonte oficial (INE-CV).

const ISLANDS: { slug: string; name: string; municipalities: string[] }[] = [
  {
    slug: 'santo-antao',
    name: 'Santo Antão',
    municipalities: ['Ribeira Grande', 'Paul', 'Porto Novo'],
  },
  { slug: 'sao-vicente', name: 'São Vicente', municipalities: ['São Vicente'] },
  {
    slug: 'sao-nicolau',
    name: 'São Nicolau',
    municipalities: ['Ribeira Brava', 'Tarrafal de São Nicolau'],
  },
  { slug: 'sal', name: 'Sal', municipalities: ['Sal'] },
  { slug: 'boa-vista', name: 'Boa Vista', municipalities: ['Boa Vista'] },
  { slug: 'maio', name: 'Maio', municipalities: ['Maio'] },
  {
    slug: 'santiago',
    name: 'Santiago',
    municipalities: [
      'Praia',
      'Ribeira Grande de Santiago',
      'São Domingos',
      'Santa Catarina',
      'São Salvador do Mundo',
      'Santa Cruz',
      'São Lourenço dos Órgãos',
      'São Miguel',
      'Tarrafal',
    ],
  },
  {
    slug: 'fogo',
    name: 'Fogo',
    municipalities: ['São Filipe', 'Santa Catarina do Fogo', 'Mosteiros'],
  },
  { slug: 'brava', name: 'Brava', municipalities: ['Brava'] },
];

const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

// ─────────────────────────── Feature flags ───────────────────────────

const FEATURE_FLAGS = [
  { key: 'pwa.install-prompt', description: 'Convite para instalar a PWA', enabled: true },
  // Ágora (2.8): fora de produção até haver regras de participação publicadas.
  {
    key: 'agora',
    description: 'Ágora: debates e grupos (2.8)',
    enabled: true,
    rules: { environments: ['development', 'test', 'staging'] },
  },
  // Agenda (2.9): fora de produção até haver eventos reais da equipa.
  {
    key: 'events',
    description: 'Agenda: eventos e inscrições (2.9)',
    enabled: true,
    rules: { environments: ['development', 'test', 'staging'] },
  },
  // Voluntariado (2.10): fora de produção até haver oportunidades reais da equipa.
  {
    key: 'volunteering',
    description: 'Voluntariado com matching (2.10)',
    enabled: true,
    rules: { environments: ['development', 'test', 'staging'] },
  },
  // Observatório (3.1): fora de produção até haver indicadores reais, com fonte.
  {
    key: 'observatory',
    description: 'Observatório: indicadores com fonte (3.1)',
    enabled: true,
    rules: { environments: ['development', 'test', 'staging'] },
  },
  // Transparência (3.2): fora de produção até haver contas reais confirmadas.
  {
    key: 'transparency',
    description: 'Transparência: receitas, despesas, doações e contratos (3.2)',
    enabled: true,
    rules: { environments: ['development', 'test', 'staging'] },
  },
  // Território e Diáspora (3.3): fora de produção até haver núcleos e comunidades reais.
  {
    key: 'territory',
    description: 'Território e Diáspora: núcleos locais e comunidades (3.3)',
    enabled: true,
    rules: { environments: ['development', 'test', 'staging'] },
  },
  // Organizações (3B.5): a plataforma é das organizações (menu, página inicial e as páginas
  // do movimento dentro da dele): ligada em todos os ambientes.
  {
    key: 'organizations',
    description: 'Organizações: bases de partidos e associações (Fase 3B)',
    enabled: true,
  },
  { key: 'ai.assistant', description: 'Assistente da República (Fase 4)', enabled: false },
  { key: 'voting.binding', description: 'Votação vinculativa (Fase 2B)', enabled: false },
  // Comentários (2.4): fora de produção até haver regras de participação publicadas.
  {
    key: 'comments',
    description: 'Comentários nas propostas (2.4)',
    enabled: true,
    rules: { environments: ['development', 'test', 'staging'] },
  },
  // Sondagens (2.6): idem, até haver regras de participação publicadas.
  {
    key: 'polls',
    description: 'Sondagens (2.6)',
    enabled: true,
    rules: { environments: ['development', 'test', 'staging'] },
  },
  // Consultas (2.7): idem.
  {
    key: 'consultations',
    description: 'Consultas sobre propostas (2.7)',
    enabled: true,
    rules: { environments: ['development', 'test', 'staging'] },
  },
];

// ─────────────────────────── DEMO ───────────────────────────

const demoId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const DEMO_USERS: { id: string; name: string; role: Role; island: string; municipality: string }[] =
  [
    {
      id: demoId(1),
      name: '[DEMO] Ana Administradora',
      role: 'SUPER_ADMIN',
      island: 'santiago',
      municipality: 'praia',
    },
    {
      id: demoId(2),
      name: '[DEMO] Bruno Editor',
      role: 'EDITOR',
      island: 'sao-vicente',
      municipality: 'sao-vicente',
    },
    {
      id: demoId(3),
      name: '[DEMO] Carla Moderadora',
      role: 'MODERATOR',
      island: 'sal',
      municipality: 'sal',
    },
    {
      id: demoId(4),
      name: '[DEMO] Daniel Membro',
      role: 'MEMBER',
      island: 'fogo',
      municipality: 'sao-filipe',
    },
    {
      id: demoId(5),
      name: '[DEMO] Eva Utilizadora',
      role: 'USER',
      island: 'santo-antao',
      municipality: 'porto-novo',
    },
    // Transparência (3.2): lança entradas; a confirmação é de outra pessoa (Ana).
    {
      id: demoId(6),
      name: '[DEMO] Filipa Tesoureira',
      role: 'FINANCE',
      island: 'santiago',
      municipality: 'praia',
    },
  ];

const DEVICE_PLATFORMS: { platform: Platform; name: string }[] = [
  { platform: 'web', name: '[DEMO] Navegador' },
  { platform: 'android', name: '[DEMO] Telemóvel Android' },
  { platform: 'windows', name: '[DEMO] Computador Windows' },
];

const PROPOSAL_SECTORS = [
  'economia',
  'educacao',
  'saude',
  'energia',
  'ambiente',
  'agricultura',
  'turismo',
  'justica',
  'juventude',
  'tecnologia',
] as const;

const PROPOSAL_STATUSES: ProposalStatus[] = [
  'public',
  'in_consultation',
  'approved',
  'implementation',
  'in_review',
  'public',
  'completed',
  'draft',
  'in_consultation',
  'archived',
];

const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'manifesto',
  'statutes',
  'program',
  'proposal',
  'report',
  'study',
  'legislation',
  'speech',
  'electoral',
  'transparency',
];

const POST_CATEGORIES = ['economia', 'educacao', 'ambiente', 'territorio', 'diaspora'] as const;

async function seedReference() {
  for (const key of ROLES) {
    await db.role.upsert({
      where: { key },
      create: {
        key,
        description: ROLE_DESCRIPTIONS[key],
        requiresMfa: ROLES_REQUIRING_MFA.includes(key),
      },
      update: {
        description: ROLE_DESCRIPTIONS[key],
        requiresMfa: ROLES_REQUIRING_MFA.includes(key),
      },
    });
  }

  // Espelho do catálogo de @republica/auth (fonte de verdade é o código; a BD serve o admin e a auditoria).
  for (const [key, description] of Object.entries(PERMISSIONS) as [Permission, string][]) {
    await db.permission.upsert({
      where: { key },
      create: { key, description },
      update: { description },
    });
  }
  await db.permission.deleteMany({ where: { key: { notIn: Object.keys(PERMISSIONS) } } });
  await db.rolePermission.deleteMany({});
  await db.rolePermission.createMany({
    data: ROLES.flatMap((roleKey) =>
      ROLE_PERMISSIONS[roleKey].map((permissionKey) => ({ roleKey, permissionKey })),
    ),
  });

  for (const [index, island] of ISLANDS.entries()) {
    const region = await db.region.upsert({
      where: { slug: island.slug },
      create: { slug: island.slug, name: island.name, sortOrder: index },
      update: { name: island.name, sortOrder: index },
    });
    for (const name of island.municipalities) {
      const slug = slugify(name);
      await db.municipality.upsert({
        where: { slug },
        create: { slug, name, regionId: region.id },
        update: { name, regionId: region.id },
      });
    }
  }

  for (const flag of FEATURE_FLAGS) {
    await db.featureFlag.upsert({
      where: { key: flag.key },
      create: flag,
      update: { description: flag.description },
    });
  }
}

async function seedDemo() {
  const demoUserIds = DEMO_USERS.map((u) => u.id);

  // Limpar DEMO anterior (as versões caem em cascata). audit_logs não é tocado: é só de acrescento.
  await db.syncOperation.deleteMany({ where: { userId: { in: demoUserIds } } });
  await db.savedItem.deleteMany({ where: { userId: { in: demoUserIds } } });
  await db.readingProgress.deleteMany({ where: { userId: { in: demoUserIds } } });
  await db.proposal.deleteMany({ where: { isDemo: true } });
  await db.poll.deleteMany({ where: { isDemo: true } }); // opções, participações e respostas em cascata
  await db.consultation.deleteMany({ where: { isDemo: true } }); // idem
  // Debates (com comentários, apoios e seguidores em cascata) e grupos DEMO.
  await db.debate.deleteMany({ where: { isDemo: true } });
  await db.group.deleteMany({ where: { isDemo: true } });
  // Eventos DEMO (as inscrições vão em cascata).
  await db.event.deleteMany({ where: { isDemo: true } });
  // Voluntariado DEMO (as candidaturas vão em cascata).
  await db.volunteerOpportunity.deleteMany({ where: { isDemo: true } });
  await db.indicator.deleteMany({ where: { isDemo: true } }); // valores em cascata
  await db.financeEntry.deleteMany({ where: { isDemo: true } });
  await db.localChapter.deleteMany({ where: { isDemo: true } });
  await db.diasporaCommunity.deleteMany({ where: { isDemo: true } });
  await db.volunteer.deleteMany({ where: { isDemo: true } });
  await db.post.deleteMany({ where: { isDemo: true } });
  await db.document.deleteMany({ where: { isDemo: true } });
  await db.device.deleteMany({ where: { isDemo: true } });
  await db.userRole.deleteMany({ where: { userId: { in: demoUserIds } } });

  const municipalities = new Map(
    (await db.municipality.findMany({ select: { id: true, slug: true } })).map((m) => [
      m.slug,
      m.id,
    ]),
  );
  const regions = new Map(
    (await db.region.findMany({ select: { id: true, slug: true } })).map((r) => [r.slug, r.id]),
  );

  for (const user of DEMO_USERS) {
    await db.user.upsert({
      where: { id: user.id },
      create: { id: user.id, isDemo: true },
      update: { isDemo: true, status: 'active', deletedAt: null },
    });
    const municipalityId = municipalities.get(user.municipality) ?? null;
    await db.profile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, displayName: user.name, municipalityId },
      update: { displayName: user.name, municipalityId },
    });
    await db.userPreferences.upsert({
      where: { userId: user.id },
      create: { userId: user.id },
      update: {},
    });
    await db.userRole.create({ data: { userId: user.id, roleKey: user.role } });
    if (user.role !== 'USER')
      await db.userRole.create({ data: { userId: user.id, roleKey: 'USER' } });
    for (const device of DEVICE_PLATFORMS) {
      await db.device.create({ data: { userId: user.id, ...device, isDemo: true } });
    }
  }

  // Coordenadora local DEMO, com âmbito limitado à ilha de Santiago: na plataforma (núcleos e
  // voluntariado) e no Movimento Libertário (as propostas da ilha, 3B.8c-4).
  for (const scopeOrganizationId of [null, FIRST_ORGANIZATION_ID]) {
    await db.userRole.create({
      data: {
        userId: demoId(4),
        roleKey: 'LOCAL_COORDINATOR',
        scopeRegionId: regions.get('santiago') ?? null,
        scopeOrganizationId,
        grantedById: demoId(1),
      },
    });
  }

  const editor = demoId(2);
  const allMunicipalityIds = [...municipalities.values()];
  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 86_400_000);

  const proposalIds: string[] = [];
  for (const [i, sector] of PROPOSAL_SECTORS.entries()) {
    const n = String(i + 1).padStart(2, '0');
    const status = PROPOSAL_STATUSES[i] ?? 'draft';
    const proposal = await db.proposal.create({
      data: {
        slug: `demo-proposta-${n}`,
        title: `[DEMO] Proposta de exemplo ${n} — ${sector}`,
        summary: DEMO_NOTE,
        problem: DEMO_NOTE,
        diagnosis: DEMO_NOTE,
        objective: DEMO_NOTE,
        solution: DEMO_NOTE,
        beneficiaries: DEMO_NOTE,
        estimatedCost: String((i + 1) * 25_000_000),
        fundingSource: '[DEMO] Fonte de financiamento de exemplo',
        timelineMonths: 12 + i * 3,
        indicators: [{ name: '[DEMO] Indicador de exemplo', target: 100, unit: '%' }],
        sources: [{ title: '[DEMO] Fonte de exemplo', url: 'https://republica.cv/demo' }],
        sector,
        priority: (['low', 'medium', 'high'] as const)[i % 3] ?? 'medium',
        status,
        municipalityId:
          i % 4 === 0 ? null : (allMunicipalityIds[i % allMunicipalityIds.length] ?? null),
        authorId: editor,
        isDemo: true,
        publishedAt: status === 'draft' || status === 'in_review' ? null : daysAgo(30 - i * 2),
      },
    });
    await db.proposalVersion.create({
      data: {
        proposalId: proposal.id,
        version: 1,
        snapshot: { title: proposal.title, summary: proposal.summary, status: proposal.status },
        changeNote: '[DEMO] Versão inicial',
        editorId: editor,
      },
    });
    proposalIds.push(proposal.id);
  }

  for (let i = 0; i < 10; i++) {
    const n = String(i + 1).padStart(2, '0');
    await db.post.create({
      data: {
        type: i < 7 ? 'news' : 'article',
        slug: `demo-noticia-${n}`,
        title: `[DEMO] Notícia de exemplo ${n}`,
        excerpt: DEMO_NOTE,
        body: `${DEMO_NOTE}\n\nParágrafo adicional de demonstração.`,
        category: POST_CATEGORIES[i % POST_CATEGORIES.length] ?? 'economia',
        status: i === 9 ? 'draft' : 'published',
        authorId: editor,
        isDemo: true,
        publishedAt: i === 9 ? null : daysAgo(i),
      },
    });
  }

  const documentIds: string[] = [];
  for (const [i, category] of DOCUMENT_CATEGORIES.entries()) {
    const n = String(i + 1).padStart(2, '0');
    const document = await db.document.create({
      data: {
        slug: `demo-documento-${n}`,
        title: `[DEMO] Documento de exemplo ${n} — ${category}`,
        description: DEMO_NOTE,
        category,
        tags: ['demo', category],
        status: 'published',
        authorId: editor,
        isDemo: true,
        publishedAt: daysAgo(40 - i),
      },
    });
    await db.documentVersion.create({
      data: {
        documentId: document.id,
        version: 1,
        changeNote: '[DEMO] Versão inicial (sem ficheiro)',
        editorId: editor,
      },
    });
    documentIds.push(document.id);
  }

  // Guardados, progresso de leitura e operações de sincronização do membro DEMO.
  const member = demoId(4);
  const memberDevices = await db.device.findMany({
    where: { userId: member },
    orderBy: { platform: 'asc' },
  });
  const [firstProposal, secondProposal] = proposalIds;
  const [firstDocument] = documentIds;
  if (firstProposal && secondProposal && firstDocument) {
    await db.savedItem.createMany({
      data: [
        { userId: member, targetType: 'proposal', targetId: firstProposal, offline: true },
        { userId: member, targetType: 'proposal', targetId: secondProposal },
        { userId: member, targetType: 'document', targetId: firstDocument, offline: true },
      ],
    });
    await db.readingProgress.create({
      data: { userId: member, targetType: 'document', targetId: firstDocument, progress: '0.4' },
    });
    await db.syncOperation.createMany({
      data: [
        {
          userId: member,
          deviceId: memberDevices[0]?.id ?? null,
          idempotencyKey: 'demo-op-001',
          type: 'saved_item.add',
          status: 'applied',
          result: { targetId: firstProposal },
        },
        {
          userId: member,
          deviceId: memberDevices[1]?.id ?? null,
          idempotencyKey: 'demo-op-002',
          type: 'preferences.update',
          status: 'conflict',
          result: { field: 'theme', resolution: 'latest-wins' },
        },
      ],
    });
  }
}

/**
 * Sondagens DEMO (2.6): perguntas neutras sobre a própria app, sem posições políticas.
 * Uma aberta para todos, uma aberta só para os filiados do Movimento Libertário e uma já
 * fechada com respostas dos utilizadores DEMO (participação e resposta gravadas em
 * separado, como na API). As abertas a todos são da plataforma (3B.7).
 */
async function seedDemoPolls() {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();
  const editor = demoId(2);
  const polls = [
    {
      question: '[DEMO] Em que horário preferes participar em encontros online?',
      options: ['Manhã', 'Tarde', 'Noite'],
      publishedAt: new Date(now - 2 * day),
      closesAt: new Date(now + 30 * day),
    },
    {
      question: '[DEMO] Que formato preferes para as reuniões do teu núcleo?',
      options: ['Presencial', 'Online', 'Misto'],
      audience: 'members' as const,
      organizationId: FIRST_ORGANIZATION_ID,
      resultsVisibility: 'after_answer' as const,
      publishedAt: new Date(now - day),
      closesAt: new Date(now + 14 * day),
    },
    {
      question: '[DEMO] Que partes da app usas mais?',
      options: ['Propostas', 'Notícias', 'Documentos', 'Agenda'],
      maxChoices: 2,
      publishedAt: new Date(now - 21 * day),
      closesAt: new Date(now - 7 * day),
      // Escolhas DEMO de cada utilizador DEMO (índices das opções).
      answers: [[0, 1], [0], [2, 3], [0, 2], [1]],
    },
  ];
  for (const { options, answers, ...poll } of polls) {
    const created = await db.poll.create({
      data: {
        ...poll,
        description: DEMO_NOTE,
        status: 'published',
        authorId: editor,
        isDemo: true,
        options: { create: options.map((label, sortOrder) => ({ label, sortOrder })) },
      },
      select: { id: true, options: { select: { id: true }, orderBy: { sortOrder: 'asc' } } },
    });
    if (!answers) continue;
    await db.pollParticipation.createMany({
      data: DEMO_USERS.slice(0, answers.length).map((u) => ({ pollId: created.id, userId: u.id })),
    });
    await db.pollAnswer.createMany({
      data: answers.flat().map((index) => ({
        pollId: created.id,
        optionId: created.options[index]?.id ?? '',
      })),
    });
  }
}

/**
 * Consultas DEMO (2.7): uma aberta sobre uma proposta DEMO "Em consulta" e uma fechada com
 * respostas dos utilizadores DEMO (escolha e escala; sem comentários inventados). As
 * perguntas pedem a opinião de quem responde; não afirmam nenhuma posição.
 */
async function seedDemoConsultations() {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();
  const proposals = await db.proposal.findMany({
    where: { isDemo: true, status: 'in_consultation' },
    select: { id: true },
    orderBy: { slug: 'asc' },
    take: 2,
  });
  const questions = [
    {
      kind: 'single_choice' as const,
      prompt: '[DEMO] Concorda com a direção geral desta proposta?',
      options: ['Concordo', 'Concordo em parte', 'Não concordo'],
    },
    {
      kind: 'scale' as const,
      prompt: '[DEMO] Que prioridade daria a esta proposta?',
      scaleMinLabel: 'Baixa',
      scaleMaxLabel: 'Alta',
    },
    {
      kind: 'multiple_choice' as const,
      prompt: '[DEMO] Que aspetos devem ser melhorados?',
      required: false,
      maxChoices: 2,
      options: ['Custo', 'Prazo', 'Beneficiários', 'Indicadores'],
    },
    {
      kind: 'text' as const,
      prompt: '[DEMO] Comentário (opcional)',
      required: false,
    },
  ];
  const consultations = [
    {
      title: '[DEMO] Consulta sobre uma proposta em consulta',
      proposalId: proposals[0]?.id ?? null,
      publishedAt: new Date(now - 3 * day),
      closesAt: new Date(now + 21 * day),
    },
    {
      title: '[DEMO] Consulta já fechada',
      proposalId: proposals[1]?.id ?? null,
      publishedAt: new Date(now - 30 * day),
      closesAt: new Date(now - 10 * day),
      // Escolhas DEMO por utilizador DEMO: [opção da 1.ª, valor da escala].
      answers: [
        [0, 4],
        [1, 3],
        [0, 5],
        [2, 2],
      ] as const,
    },
  ];
  for (const { answers, ...consultation } of consultations) {
    const created = await db.consultation.create({
      data: {
        ...consultation,
        // Sobre propostas do Movimento Libertário: são dele (3B.7).
        organizationId: FIRST_ORGANIZATION_ID,
        description: DEMO_NOTE,
        status: 'published',
        authorId: demoId(2),
        isDemo: true,
        questions: {
          create: questions.map(({ options, ...q }, sortOrder) => ({
            ...q,
            sortOrder,
            options: { create: (options ?? []).map((label, i) => ({ label, sortOrder: i })) },
          })),
        },
      },
      select: {
        id: true,
        questions: {
          select: { id: true, options: { select: { id: true }, orderBy: { sortOrder: 'asc' } } },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!answers) continue;
    const [choice, scale] = created.questions;
    if (!choice || !scale) continue;
    // Participação e respostas gravadas em separado, como na API.
    await db.consultationParticipation.createMany({
      data: DEMO_USERS.slice(0, answers.length).map((u) => ({
        consultationId: created.id,
        userId: u.id,
      })),
    });
    await db.consultationAnswer.createMany({
      data: answers.flatMap(([option, value]) => [
        {
          consultationId: created.id,
          questionId: choice.id,
          optionId: choice.options[option]?.id ?? '',
        },
        { consultationId: created.id, questionId: scale.id, scaleValue: value },
      ]),
    });
  }
}

/**
 * Ágora DEMO (2.8): dois grupos criados pelo membro DEMO e três debates sobre temas neutros
 * da vida comunitária (sem posições políticas), com comentários, apoios e seguidores.
 */
async function seedDemoAgora() {
  const hour = 60 * 60 * 1000;
  const now = Date.now();
  const member = demoId(4);
  const user = demoId(5);
  const groups = [
    {
      slug: 'demo-leitura-e-bibliotecas',
      name: '[DEMO] Leitura e bibliotecas',
      description: `[DEMO] Grupo para partilhar ideias sobre leitura e bibliotecas comunitárias. ${DEMO_NOTE}`,
    },
    {
      slug: 'demo-desporto-no-bairro',
      name: '[DEMO] Desporto no bairro',
      description: `[DEMO] Grupo sobre atividades desportivas de proximidade. ${DEMO_NOTE}`,
    },
  ];
  const groupIds: string[] = [];
  for (const g of groups) {
    const created = await db.group.create({
      data: {
        ...g,
        creatorId: member,
        isDemo: true,
        members: {
          create: [
            { userId: member, role: 'owner' },
            { userId: user, role: 'member' },
          ],
        },
      },
      select: { id: true },
    });
    groupIds.push(created.id);
  }
  const debates = [
    {
      slug: 'demo-reunioes-de-bairro-mais-participadas',
      title: '[DEMO] Como tornar as reuniões de bairro mais participadas?',
      body: `[DEMO] Que horários, formatos e lugares ajudam mais pessoas a participar? ${DEMO_NOTE}`,
      authorId: user,
      groupId: null,
      hoursAgo: 2,
      comments: [
        {
          authorId: member,
          body: '[DEMO] Ao fim da tarde, com transmissão online para quem não pode ir.',
        },
        {
          authorId: demoId(2),
          body: '[DEMO] Um resumo escrito depois de cada reunião também ajuda.',
        },
      ],
    },
    {
      slug: 'demo-bibliotecas-comunitarias',
      title: '[DEMO] Ideias para bibliotecas comunitárias',
      body: `[DEMO] Que tipo de livros e atividades gostaria de ver numa biblioteca do seu bairro? ${DEMO_NOTE}`,
      authorId: member,
      groupId: groupIds[0] ?? null,
      hoursAgo: 26,
      comments: [{ authorId: user, body: '[DEMO] Clubes de leitura para jovens, ao sábado.' }],
    },
    {
      slug: 'demo-torneios-de-bairro',
      title: '[DEMO] Torneios de bairro ao fim de semana',
      body: `[DEMO] Que modalidades e horários fariam sentido para torneios locais? ${DEMO_NOTE}`,
      authorId: member,
      groupId: groupIds[1] ?? null,
      hoursAgo: 72,
      comments: [],
    },
  ];
  for (const { comments, hoursAgo, ...debate } of debates) {
    const at = new Date(now - hoursAgo * hour);
    const created = await db.debate.create({
      data: {
        ...debate,
        isDemo: true,
        createdAt: at,
        lastActivityAt: comments.length > 0 ? new Date(at.getTime() + hour) : at,
        follows: { create: [{ userId: debate.authorId }] },
        endorsements: { create: [{ userId: debate.authorId === member ? user : member }] },
      },
      select: { id: true },
    });
    for (const [i, c] of comments.entries()) {
      await db.comment.create({
        data: {
          debateId: created.id,
          ...c,
          isDemo: true,
          createdAt: new Date(at.getTime() + (i + 1) * 30 * 60 * 1000),
        },
      });
    }
  }
}

/**
 * Agenda DEMO (2.9): cinco eventos neutros da vida comunitária (sem posições políticas),
 * criados pela equipa DEMO: quatro que vêm aí (presencial, online, híbrido só para membros
 * e um cancelado) e um que já passou. Horas em Cabo Verde (UTC-1).
 */
async function seedDemoEvents() {
  const day = 24 * 60 * 60 * 1000;
  const hour = 60 * 60 * 1000;
  // Meia-noite UTC de hoje + n dias + h horas UTC (18h em Cabo Verde = 19h UTC).
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const at = (days: number, utcHour: number) =>
    new Date(today.getTime() + days * day + utcHour * hour);
  const municipality = async (slug: string) =>
    (await db.municipality.findUnique({ where: { slug }, select: { id: true } }))?.id ?? null;
  const editor = demoId(2);
  const events = [
    {
      slug: 'demo-encontro-de-apresentacao-na-praia',
      title: '[DEMO] Encontro de apresentação na Praia',
      summary: '[DEMO] Conversa aberta para conhecer a plataforma e tirar dúvidas.',
      description: `[DEMO] Apresentação da plataforma e conversa aberta. ${DEMO_NOTE}`,
      format: 'in_person' as const,
      startsAt: at(10, 19),
      endsAt: at(10, 21),
      venue: '[DEMO] Sala de reuniões comunitária',
      address: '[DEMO] Morada fictícia, Praia',
      municipalityId: await municipality('praia'),
      capacity: 80,
      audience: 'everyone' as const,
      registrants: [demoId(4), demoId(5)],
    },
    {
      slug: 'demo-conversa-online-com-a-diaspora',
      title: '[DEMO] Conversa online com a diáspora',
      summary: '[DEMO] Encontro por vídeo para quem vive fora de Cabo Verde.',
      description: `[DEMO] A ligação da transmissão é publicada antes do evento. ${DEMO_NOTE}`,
      format: 'online' as const,
      startsAt: at(14, 20),
      endsAt: at(14, 21),
      venue: null,
      address: null,
      municipalityId: null,
      capacity: null,
      audience: 'everyone' as const,
      registrants: [demoId(5)],
    },
    {
      slug: 'demo-oficina-de-propostas-em-sao-vicente',
      title: '[DEMO] Oficina de propostas em São Vicente',
      summary: '[DEMO] Como escrever uma proposta clara, com exemplos práticos.',
      description: `[DEMO] Oficina prática, presencial e com transmissão. ${DEMO_NOTE}`,
      format: 'hybrid' as const,
      startsAt: at(21, 15),
      endsAt: at(21, 18),
      venue: '[DEMO] Centro cultural',
      address: '[DEMO] Morada fictícia, Mindelo',
      municipalityId: await municipality('sao-vicente'),
      capacity: 2,
      // Só para os filiados do Movimento Libertário: é dele (os abertos a todos são da
      // plataforma, 3B.8).
      audience: 'members' as const,
      organizationId: FIRST_ORGANIZATION_ID,
      registrants: [demoId(4)],
    },
    {
      slug: 'demo-limpeza-de-praia-comunitaria-no-sal',
      title: '[DEMO] Limpeza de praia comunitária no Sal',
      summary: '[DEMO] Manhã de voluntariado ambiental.',
      description: `[DEMO] Atividade ao ar livre. ${DEMO_NOTE}`,
      format: 'in_person' as const,
      startsAt: at(28, 10),
      endsAt: at(28, 13),
      venue: '[DEMO] Ponto de encontro na praia',
      address: null,
      municipalityId: await municipality('sal'),
      capacity: null,
      audience: 'everyone' as const,
      registrants: [] as string[],
      cancelled: '[DEMO] Previsão de mau tempo; será marcada nova data.',
    },
    {
      slug: 'demo-assembleia-aberta-de-outubro',
      title: '[DEMO] Assembleia aberta de outubro',
      summary: '[DEMO] Encontro já realizado (exemplo de evento passado).',
      description: `[DEMO] Evento passado. ${DEMO_NOTE}`,
      format: 'in_person' as const,
      startsAt: at(-20, 19),
      endsAt: at(-20, 21),
      venue: '[DEMO] Sala de reuniões comunitária',
      address: '[DEMO] Morada fictícia, Praia',
      municipalityId: await municipality('praia'),
      capacity: 50,
      audience: 'everyone' as const,
      registrants: [demoId(4), demoId(5)],
    },
  ];
  for (const { registrants, cancelled, ...e } of events) {
    await db.event.create({
      data: {
        ...e,
        status: cancelled ? 'cancelled' : 'published',
        publishedAt: new Date(e.startsAt.getTime() - 30 * day),
        ...(cancelled && { cancelledAt: new Date(), cancelReason: cancelled }),
        authorId: editor,
        isDemo: true,
        registrations: { create: registrants.map((userId) => ({ userId })) },
      },
    });
  }
}

/**
 * Voluntariado DEMO (2.10): três oportunidades neutras da equipa DEMO (presencial na Praia, à
 * distância e no Sal) e dois perfis de voluntário DEMO. Os perfis DEMO não recebem avisos
 * (as sugestões continuam a aparecer no próprio perfil).
 */
async function seedDemoVolunteering() {
  const municipality = async (slug: string) =>
    (await db.municipality.findUnique({ where: { slug }, select: { id: true } }))?.id ?? null;
  const admin = demoId(1);
  const opportunities = [
    {
      slug: 'demo-fotografia-para-eventos-na-praia',
      title: '[DEMO] Fotografia para eventos na Praia',
      description: `[DEMO] Fotografar encontros comunitários ao fim de semana. ${DEMO_NOTE}`,
      areas: ['communication', 'audiovisual'] as const,
      skills: ['fotografia'],
      availability: ['weekend'] as const,
      remote: false,
      municipalityId: await municipality('praia'),
      spots: 3,
    },
    {
      slug: 'demo-traducao-de-documentos-a-distancia',
      title: '[DEMO] Tradução de documentos (à distância)',
      description: `[DEMO] Traduzir textos curtos para inglês e francês. ${DEMO_NOTE}`,
      areas: ['translation'] as const,
      skills: ['inglês', 'francês'],
      availability: ['weekday_evening', 'weekend'] as const,
      remote: true,
      municipalityId: null,
      spots: null,
    },
    {
      slug: 'demo-apoio-a-limpeza-comunitaria-no-sal',
      title: '[DEMO] Apoio à organização de uma limpeza comunitária no Sal',
      description: `[DEMO] Ajudar a organizar uma manhã de limpeza. ${DEMO_NOTE}`,
      areas: ['organization', 'community'] as const,
      skills: [],
      availability: ['weekend'] as const,
      remote: false,
      municipalityId: await municipality('sal'),
      spots: 10,
    },
  ];
  for (const o of opportunities) {
    await db.volunteerOpportunity.create({
      data: {
        ...o,
        areas: [...o.areas],
        availability: [...o.availability],
        status: 'open',
        publishedAt: new Date(),
        createdById: admin,
        isDemo: true,
      },
    });
  }
  await db.volunteer.create({
    data: {
      userId: demoId(4),
      areas: ['communication', 'design'],
      skills: ['fotografia', 'redes sociais'],
      availability: ['weekend'],
      municipalityId: await municipality('praia'),
      suggestions: false,
      isDemo: true,
    },
  });
  await db.volunteer.create({
    data: {
      userId: demoId(5),
      areas: ['translation', 'education'],
      skills: ['inglês'],
      availability: ['weekday_evening'],
      remote: true,
      diasporaCountry: 'PT',
      suggestions: false,
      isDemo: true,
    },
  });
}

/**
 * Observatório (3.1): três indicadores DEMO, um por frequência. Números e fonte são
 * fictícios e dizem-no (título, fonte e metodologia); nunca vão para produção.
 */
async function seedDemoObservatory() {
  const source = {
    sourceName: '[DEMO] Fonte fictícia (dados inventados para testar a interface)',
    sourceUrl: 'https://example.org/republica-demo',
  };
  const methodology = `[DEMO] Valores inventados para demonstração: não são dados reais. ${DEMO_NOTE}`;
  const indicators = [
    {
      slug: 'demo-taxa-de-desemprego',
      theme: 'unemployment' as const,
      title: '[DEMO] Taxa de desemprego',
      unit: '%',
      decimals: 1,
      frequency: 'year' as const,
      values: [14.2, 13.5, 12.8, 13.9, 12.1, 11.4].map((value, i) => ({
        periodStart: new Date(Date.UTC(2019 + i, 0, 1)),
        value,
      })),
    },
    {
      slug: 'demo-inflacao-homologa',
      theme: 'inflation' as const,
      title: '[DEMO] Inflação homóloga',
      unit: '%',
      decimals: 1,
      frequency: 'quarter' as const,
      values: [1.2, 1.8, 2.4, 3.1, 2.7, 2.2, 1.9, 1.6].map((value, i) => ({
        periodStart: new Date(Date.UTC(2023 + Math.floor(i / 4), (i % 4) * 3, 1)),
        value,
      })),
    },
    {
      slug: 'demo-hospedes-em-alojamento-turistico',
      theme: 'tourism' as const,
      title: '[DEMO] Hóspedes em alojamento turístico',
      unit: 'hóspedes',
      decimals: 0,
      frequency: 'month' as const,
      values: [
        61000, 58000, 64000, 52000, 47000, 43000, 55000, 60000, 49000, 51000, 57000, 66000,
      ].map((value, i) => ({ periodStart: new Date(Date.UTC(2024, i, 1)), value })),
    },
  ];
  for (const { values, ...indicator } of indicators) {
    await db.indicator.create({
      data: {
        ...indicator,
        ...source,
        methodology,
        status: 'published',
        publishedAt: new Date(),
        authorId: demoId(1),
        isDemo: true,
        values: { create: values },
      },
    });
  }
}

/**
 * Transparência (3.2): entradas DEMO de um ano, já confirmadas. Valores fictícios e
 * assinalados ([DEMO]); doações e pessoas sem nome, como nas reais. Nunca em produção.
 */
async function seedDemoFinance() {
  const year = new Date().getUTCFullYear();
  const on = (month: number, day: number) => new Date(Date.UTC(year, month - 1, day));
  const entries = [
    {
      kind: 'revenue',
      category: 'membership_fees',
      occurredOn: on(1, 31),
      amount: '45000.00',
      description: 'Quotas de janeiro',
    },
    {
      kind: 'revenue',
      category: 'membership_fees',
      occurredOn: on(2, 28),
      amount: '47500.00',
      description: 'Quotas de fevereiro',
    },
    {
      kind: 'revenue',
      category: 'events',
      occurredOn: on(3, 15),
      amount: '18000.00',
      description: 'Inscrições num encontro',
    },
    {
      kind: 'donation',
      counterpartyKind: 'person',
      occurredOn: on(2, 10),
      amount: '10000.00',
      description: 'Doação de um particular',
    },
    {
      kind: 'donation',
      counterpartyKind: 'organization',
      occurredOn: on(3, 2),
      amount: '25000.00',
      description: 'Doação de uma empresa',
    },
    {
      kind: 'expense',
      category: 'rent',
      occurredOn: on(1, 5),
      amount: '30000.00',
      counterpartyKind: 'organization',
      counterpartyName: '[DEMO] Imobiliária Exemplo, Lda.',
      description: 'Renda da sede (janeiro)',
    },
    {
      kind: 'expense',
      category: 'communication',
      occurredOn: on(2, 20),
      amount: '12500.00',
      counterpartyKind: 'organization',
      counterpartyName: '[DEMO] Gráfica Exemplo',
      description: 'Impressão de folhetos',
    },
    {
      kind: 'expense',
      category: 'travel',
      occurredOn: on(3, 8),
      amount: '8200.00',
      counterpartyKind: 'person',
      description: 'Deslocação para um encontro',
    },
    {
      kind: 'contract',
      category: 'services',
      occurredOn: on(1, 15),
      amount: '60000.00',
      counterpartyKind: 'organization',
      counterpartyName: '[DEMO] Contabilidade Exemplo',
      description: 'Contrato anual de contabilidade',
    },
  ] as const;
  for (const e of entries) {
    await db.financeEntry.create({
      data: {
        ...e,
        description: `[DEMO] ${e.description}. ${DEMO_NOTE}`,
        status: 'published',
        // Quatro olhos: preparada pela tesouraria, confirmada pela administração.
        preparedById: demoId(6),
        confirmedById: demoId(1),
        confirmedAt: new Date(),
        isDemo: true,
      },
    });
  }
}

/**
 * Território e Diáspora (3.3): núcleos e comunidades DEMO, publicados. Só funções e
 * emails fictícios (example.org) — nunca pessoas.
 */
async function seedDemoTerritory() {
  const municipality = async (slug: string) =>
    (await db.municipality.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id;
  const chapters = [
    {
      slug: 'demo-nucleo-da-praia',
      name: '[DEMO] Núcleo da Praia',
      municipality: 'praia',
      email: 'praia.demo@example.org',
    },
    {
      slug: 'demo-nucleo-de-sao-vicente',
      name: '[DEMO] Núcleo de São Vicente',
      municipality: 'sao-vicente',
      email: 'saovicente.demo@example.org',
    },
    { slug: 'demo-nucleo-do-sal', name: '[DEMO] Núcleo do Sal', municipality: 'sal', email: null },
  ];
  for (const c of chapters) {
    await db.localChapter.create({
      data: {
        slug: c.slug,
        name: c.name,
        municipalityId: await municipality(c.municipality),
        description: `[DEMO] Núcleo local de demonstração. ${DEMO_NOTE}`,
        email: c.email,
        functions: ['Coordenação', 'Comunicação', 'Voluntariado'],
        status: 'published',
        publishedAt: new Date(),
        isDemo: true,
      },
    });
  }
  const communities = [
    { slug: 'demo-comunidade-em-portugal', name: '[DEMO] Comunidade em Portugal', country: 'PT' },
    {
      slug: 'demo-comunidade-nos-estados-unidos',
      name: '[DEMO] Comunidade nos Estados Unidos',
      country: 'US',
    },
    { slug: 'demo-comunidade-em-franca', name: '[DEMO] Comunidade em França', country: 'FR' },
  ];
  for (const c of communities) {
    await db.diasporaCommunity.create({
      data: {
        ...c,
        description: `[DEMO] Comunidade da diáspora de demonstração. ${DEMO_NOTE}`,
        email: `${c.country.toLowerCase()}.demo@example.org`,
        functions: ['Coordenação', 'Comunicação'],
        status: 'published',
        publishedAt: new Date(),
        isDemo: true,
      },
    });
  }
}

/**
 * Organizações DEMO (ADR-019, 3B.3): um partido e uma associação fictícios, verificados,
 * com o Bruno (DEMO) na direção dos dois, para testar o painel das organizações (pede o
 * segundo fator). Os papéis anteriores já saíram com os dos utilizadores DEMO (seedDemo).
 */
async function seedDemoOrganizations() {
  const organizations = [
    {
      slug: 'demo-partido-exemplo',
      kind: 'party' as const,
      name: '[DEMO] Partido Exemplo',
      acronym: 'DEMO-PE',
      accentColor: '#7A3E9D',
      description: `[DEMO] Partido fictício para testar o painel das organizações. ${DEMO_NOTE}`,
      contactEmail: 'partido.demo@example.org',
    },
    {
      slug: 'demo-associacao-exemplo',
      kind: 'association' as const,
      name: '[DEMO] Associação Exemplo',
      acronym: 'DEMO-AE',
      accentColor: '#0E7C86',
      description: `[DEMO] Associação fictícia para testar o painel das organizações. ${DEMO_NOTE}`,
      contactEmail: 'associacao.demo@example.org',
    },
  ];
  for (const { slug, kind, ...data } of organizations) {
    const verified = {
      status: 'verified' as const,
      verifiedAt: new Date(),
      verifiedById: demoId(1),
    };
    const org = await db.organization.upsert({
      where: { slug },
      create: { slug, kind, ...data, ...verified, isDemo: true },
      update: { ...data, ...verified, isDemo: true },
      select: { id: true },
    });
    await db.userRole.create({
      data: {
        userId: demoId(2),
        roleKey: 'ORG_ADMIN',
        scopeOrganizationId: org.id,
        grantedById: demoId(1),
      },
    });
  }
}

async function main() {
  await seedReference();
  await seedDemo();
  await seedDemoPolls();
  await seedDemoConsultations();
  await seedDemoAgora();
  await seedDemoEvents();
  await seedDemoVolunteering();
  await seedDemoObservatory();
  await seedDemoFinance();
  await seedDemoTerritory();
  await seedDemoOrganizations();
  const counts = {
    papéis: await db.role.count(),
    ilhas: await db.region.count(),
    concelhos: await db.municipality.count(),
    utilizadoresDemo: await db.user.count({ where: { isDemo: true } }),
    dispositivosDemo: await db.device.count({ where: { isDemo: true } }),
    propostasDemo: await db.proposal.count({ where: { isDemo: true } }),
    notíciasDemo: await db.post.count({ where: { isDemo: true } }),
    documentosDemo: await db.document.count({ where: { isDemo: true } }),
    sondagensDemo: await db.poll.count({ where: { isDemo: true } }),
    consultasDemo: await db.consultation.count({ where: { isDemo: true } }),
    debatesDemo: await db.debate.count({ where: { isDemo: true } }),
    gruposDemo: await db.group.count({ where: { isDemo: true } }),
    eventosDemo: await db.event.count({ where: { isDemo: true } }),
    oportunidadesDemo: await db.volunteerOpportunity.count({ where: { isDemo: true } }),
    indicadoresDemo: await db.indicator.count({ where: { isDemo: true } }),
    entradasFinanceirasDemo: await db.financeEntry.count({ where: { isDemo: true } }),
    nucleosDemo: await db.localChapter.count({ where: { isDemo: true } }),
    comunidadesDemo: await db.diasporaCommunity.count({ where: { isDemo: true } }),
    organizaçõesDemo: await db.organization.count({ where: { isDemo: true } }),
    featureFlags: await db.featureFlag.count(),
  };
  console.warn('Seed concluído:', counts);
  await seedDemoAuthUsers();
}

// ─────────────────────── Contas de login DEMO (Supabase Auth) ───────────────────────

const demoEmail = (role: Role) => `demo.${role.toLowerCase().replace(/_/g, '-')}@republica.cv`;

/**
 * Cria no Supabase Auth as contas dos utilizadores DEMO, com os MESMOS ids das linhas `users`.
 * Email já confirmado (não envia emails). Password comum, guardada só no .env.local
 * (DEMO_USERS_PASSWORD); se não existir, é gerada e acrescentada ao .env.local.
 * Ignorado se faltar SUPABASE_URL ou SUPABASE_SECRET_KEY (ex.: CI).
 */
async function seedDemoAuthUsers() {
  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    console.warn('Contas DEMO no Supabase Auth: ignorado (sem SUPABASE_URL/SUPABASE_SECRET_KEY).');
    return;
  }

  let password = process.env.DEMO_USERS_PASSWORD;
  if (!password) {
    password = `Demo-${randomBytes(12).toString('base64url')}`;
    if (existsSync(rootEnv)) {
      appendFileSync(
        rootEnv,
        `\n# Password comum das contas DEMO (gerada pelo seed; só desenvolvimento)\nDEMO_USERS_PASSWORD=${password}\n`,
      );
      console.warn(
        'Password das contas DEMO gerada e guardada em .env.local (DEMO_USERS_PASSWORD).',
      );
    }
  }

  const headers = {
    apikey: secret,
    Authorization: `Bearer ${secret}`,
    'Content-Type': 'application/json',
  };
  for (const user of DEMO_USERS) {
    const body = {
      email: demoEmail(user.role),
      password,
      email_confirm: true,
      user_metadata: { full_name: user.name, is_demo: true },
    };
    const created = await fetch(`${url}/auth/v1/admin/users`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ id: user.id, ...body }),
    });
    if (created.ok) continue;
    // Já existe: atualizar (password e metadados) para o seed continuar idempotente.
    const updated = await fetch(`${url}/auth/v1/admin/users/${user.id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body),
    });
    if (!updated.ok) {
      throw new Error(
        `Supabase Auth recusou a conta DEMO ${body.email}: ${created.status} / ${updated.status} ${await updated.text()}`,
      );
    }
  }
  console.warn(
    `Contas DEMO no Supabase Auth: ${DEMO_USERS.map((u) => demoEmail(u.role)).join(', ')}`,
  );
}

try {
  await main();
} finally {
  await db.$disconnect();
}
