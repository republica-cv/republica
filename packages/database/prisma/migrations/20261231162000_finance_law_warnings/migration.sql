-- 3B.9a: os avisos da lei que quem lançou aceitou (só nos partidos, Lei n.º 102/V/99), para
-- quem confirma os ver. As entradas que já existiam ficam sem avisos.

-- AlterTable
ALTER TABLE "finance_entries" ADD COLUMN     "law_warnings" TEXT[] DEFAULT ARRAY[]::TEXT[];
