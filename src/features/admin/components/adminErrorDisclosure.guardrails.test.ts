import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const ADMIN_OPERATIONAL_ERROR_UI_FILES = [
  "src/app/(app)/admin/error.tsx",
  "src/features/admin/components/adminDashboardSectionsCopy.ts",
  "src/features/admin/components/AdminAudienceSection.tsx",
  "src/features/admin/components/AdminCommunicationsDesk.tsx",
  "src/features/admin/components/AdminDashboardSections.tsx",
  "src/features/admin/components/AdminNotificationsSection.tsx",
  "src/features/admin/components/AdminRagKnowledgeSection.tsx",
  "src/features/admin/components/AdminRagIngestionForm.tsx",
  "src/features/admin/components/AdminRagNotices.tsx",
  "src/features/admin/components/AdminRagStatusPanel.tsx",
  "src/features/admin/components/AdminReleasesSection.tsx",
  "src/features/admin/components/AdminReviewInboxSummary.tsx",
  "src/features/admin/components/AdminReviewQueueSections.tsx",
  "src/features/admin/components/AdminSystemHealthSummary.tsx",
  "src/features/admin/components/AdminWorkspaceQuickJump.tsx",
  "src/features/communications/components/AdminAudienceContactCard.tsx",
  "src/features/communications/components/AdminContentReleaseCard.tsx",
  "src/features/communications/components/CreateContentReleaseForm.tsx",
  "src/features/communications/components/DeleteContentReleaseForm.tsx",
  "src/features/communications/components/SendContentReleaseForm.tsx",
  "src/features/communications/components/SendContentReleasePreviewForm.tsx",
  "src/features/communications/components/SyncAudienceContactsForm.tsx",
  "src/features/notifications/components/AdminNotificationEventCard.tsx",
] as const;

const ADMIN_TECHNICAL_DISCLOSURE_FILES = [
  "src/app/(app)/admin/error.tsx",
  "src/features/admin/components/AdminRagStatusPanel.tsx",
  "src/features/admin/components/AdminRagNotices.tsx",
  "src/features/communications/components/AdminAudienceContactCard.tsx",
  "src/features/communications/components/AdminContentReleaseCard.tsx",
  "src/features/notifications/components/AdminNotificationEventCard.tsx",
] as const;

function readProjectFile(relativePath: string) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("admin error disclosure guardrails", () => {
  it("keeps raw database-error prefixes out of admin-facing copy", () => {
    for (const relativePath of ADMIN_OPERATIONAL_ERROR_UI_FILES) {
      const source = readProjectFile(relativePath);

      expect(source, relativePath).not.toMatch(/Database Error:|Databasefout:/);
    }
  });

  it("uses the admin disclosure primitive instead of direct error notices", () => {
    for (const relativePath of ADMIN_OPERATIONAL_ERROR_UI_FILES) {
      const source = readProjectFile(relativePath);

      expect(source, relativePath).not.toMatch(
        /<StatusNotice\b[^>]*tone=["']error["']/,
      );
    }
  });

  it("renders technical disclosures in operational failure views", () => {
    for (const relativePath of ADMIN_TECHNICAL_DISCLOSURE_FILES) {
      const source = readProjectFile(relativePath);

      expect(source, relativePath).toMatch(
        /<(AdminErrorDisclosure|AdminTechnicalDetails)\b/,
      );
    }
  });
});
