-- 3B.9a: as doações anónimas, sem nome, só nas doações. Vem numa migração à parte porque o
-- valor novo do enum só se pode usar depois de a anterior ficar gravada.

ALTER TABLE "finance_entries" DROP CONSTRAINT "finance_entries_counterparty_check";
ALTER TABLE "finance_entries" ADD CONSTRAINT "finance_entries_counterparty_check"
  CHECK (
    ("counterparty_kind" IS NULL AND "counterparty_name" IS NULL)
    OR ("counterparty_kind" = 'person' AND "counterparty_name" IS NULL)
    OR ("counterparty_kind" = 'anonymous' AND "kind" = 'donation' AND "counterparty_name" IS NULL)
    OR ("counterparty_kind" = 'organization' AND ("kind" = 'donation' OR length(btrim("counterparty_name")) > 0))
  );
