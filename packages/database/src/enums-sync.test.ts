import {
  COMMENT_STATUSES,
  CONTENT_STATUSES,
  DOCUMENT_CATEGORIES,
  MEMBERSHIP_STATUSES,
  NOTIFICATION_CATEGORIES,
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
  ContentStatus,
  DocumentCategory,
  MembershipStatus,
  NotificationCategory,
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
] as const)('enum %s', (_name, contract, prismaEnum) => {
  it('coincide entre validation e base de dados', () => {
    expect([...contract].sort()).toEqual(Object.values(prismaEnum).sort());
  });
});
