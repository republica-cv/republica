#!/usr/bin/env bash
# Proteção do `main` (docs/contributing.md#proteção-do-main): merge só por PR, com o
# check "CI verde" obrigatório e atualizado com o main, sem push direto nem force-push,
# histórico linear. Em repositórios privados exige GitHub Pro (sem ele, a API devolve 403).
#
# Uso: scripts/github/protect-main.sh [dono/repositório]
#   (sem argumento, usa o repositório do diretório atual)
set -euo pipefail

repo="${1:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
echo "Repositório: $repo"

# Só squash, e a branch apagada depois do merge (grátis em qualquer plano).
gh api -X PATCH "repos/$repo" \
  -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
  -F delete_branch_on_merge=true --silent
echo "✓ Merge só por squash; branch apagada depois do merge."

body=$(cat <<'JSON'
{
  "required_status_checks": { "strict": true, "checks": [{ "context": "CI verde" }] },
  "enforce_admins": true,
  "required_pull_request_reviews": null,
  "restrictions": null,
  "required_linear_history": true,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
JSON
)

if out=$(gh api -X PUT "repos/$repo/branches/main/protection" --input - <<<"$body" 2>&1); then
  echo "✓ main protegido: PR obrigatório com \"CI verde\", sem push direto nem force-push."
else
  if grep -q "Upgrade to GitHub Pro" <<<"$out"; then
    echo "✗ O GitHub recusou: repositório privado sem GitHub Pro (ou tornar o repositório público)."
    echo "  Até lá, a regra cumpre-se por processo (docs/contributing.md)."
  else
    echo "✗ Erro ao proteger o main:" >&2
    echo "$out" >&2
  fi
  exit 1
fi
