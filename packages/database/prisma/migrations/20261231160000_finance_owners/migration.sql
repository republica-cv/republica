-- 3B.9a: as contas são de um dono, uma organização ou a plataforma REPÚBLICA (organization_id
-- vazio), cada uma com as suas. As que já existiam continuam do Movimento Libertário.
-- Também o meio de pagamento e as doações anónimas, para os avisos da lei nos partidos
-- (Lei n.º 102/V/99, art. 24.º). Só acrescenta: nada do que existe muda.

-- CreateEnum
CREATE TYPE "finance_payment_method" AS ENUM ('bank', 'cash', 'other');

-- AlterEnum
ALTER TYPE "finance_counterparty" ADD VALUE 'anonymous';

-- AlterTable
ALTER TABLE "finance_entries" ADD COLUMN "payment_method" "finance_payment_method",
ALTER COLUMN "organization_id" DROP NOT NULL,
ALTER COLUMN "organization_id" DROP DEFAULT;
