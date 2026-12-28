-- A plataforma é a REPÚBLICA; o movimento, a organização n.º 1, passa a chamar-se
-- «Movimento Libertário» (decisão do fundador, 2026-12-28, ADR-019, entrega 3B.5a). Só os
-- dados: o id fica, e com ele todo o conteúdo e as adesões que já são do movimento.

UPDATE "organizations"
SET "name" = 'Movimento Libertário', "slug" = 'libertario', "updated_at" = now()
WHERE "id" = '00000000-0000-4000-9000-000000000001' AND "slug" = 'republica';
