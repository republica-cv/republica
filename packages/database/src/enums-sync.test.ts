import {
  COMMENT_STATUSES,
  CONSULTATION_QUESTION_KINDS,
  CONSULTATION_SCOPES,
  CONTENT_STATUSES,
  DOCUMENT_CATEGORIES,
  GROUP_ROLES,
  MEMBERSHIP_STATUSES,
  NOTIFICATION_CATEGORIES,
  POLL_AUDIENCES,
  POLL_RESULTS_VISIBILITIES,
  POLL_STATUSES,
  REPORT_CATEGORIES,
  REPORT_STATUSES,
  POST_TYPES,
  PROPOSAL_PRIORITIES,
  PROPOSAL_STATUSES,
  VISIBILITIES,
} from '@republica/validation';
import { describe, expect, it } from 'vitest';
import {
  CommentStatus,
  ConsultationQuestionKind,
  ConsultationScope,
  ContentStatus,
  DocumentCategory,
  GroupRole,
  MembershipStatus,
  NotificationCategory,
  PollAudience,
  PollResultsVisibility,
  PollStatus,
  ReportCategory,
  ReportStatus,
  PostType,
  ProposalPriority,
  ProposalStatus,
  Visibility,
} from './generated/prisma/enums.ts';

/** Os contratos (@republica/validation) e a BD (enums Prisma) têm de ter exatamente os mesmos valores. */
describe.each([
  ['ProposalStatus', PROPOSAL_STATUSES, ProposalStatus],
  ['ProposalPriority', PROPOSAL_PRIORITIES, ProposalPriority],
  ['ContentStatus', CONTENT_STATUSES, ContentStatus],
  ['PostType', POST_TYPES, PostType],
  ['DocumentCategory', DOCUMENT_CATEGORIES, DocumentCategory],
  ['Visibility', VISIBILITIES, Visibility],
  ['MembershipStatus', MEMBERSHIP_STATUSES, MembershipStatus],
  ['CommentStatus', COMMENT_STATUSES, CommentStatus],
  ['ReportCategory', REPORT_CATEGORIES, ReportCategory],
  ['ReportStatus', REPORT_STATUSES, ReportStatus],
  ['NotificationCategory', NOTIFICATION_CATEGORIES, NotificationCategory],
  ['PollStatus', POLL_STATUSES, PollStatus],
  ['PollAudience', POLL_AUDIENCES, PollAudience],
  ['PollResultsVisibility', POLL_RESULTS_VISIBILITIES, PollResultsVisibility],
  ['ConsultationQuestionKind', CONSULTATION_QUESTION_KINDS, ConsultationQuestionKind],
  ['ConsultationScope', CONSULTATION_SCOPES, ConsultationScope],
  ['GroupRole', GROUP_ROLES, GroupRole],
] as const)('enum %s', (_name, contract, prismaEnum) => {
  it('coincide entre validation e base de dados', () => {
    expect([...contract].sort()).toEqual(Object.values(prismaEnum).sort());
  });
});
