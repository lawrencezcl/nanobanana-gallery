#!/usr/bin/env bash
set -euo pipefail

BASE="${1:-https://bananagallery.art}"
echo "=== Running BananaGallery.art SEO & Growth Audit against ${BASE} ==="

# 1. Homepage visible HTML body > 1,500 bytes (Edge SSR pre-rendered inside #root)
HOME_HTML=$(curl -fsSL "$BASE/")
HOME_TEXT_LEN=$(echo "$HOME_HTML" | sed 's/<script[^>]*>.*<\/script>//g; s/<[^>]*>//g' | wc -c | tr -d ' ')
echo "[1] Homepage visible text bytes: ${HOME_TEXT_LEN}"
[ "$HOME_TEXT_LEN" -gt 1500 ] || { echo "FAIL: homepage body too short ($HOME_TEXT_LEN)"; exit 1; }

# 2. Prompt detail page renders full prompt content in HTML without JS
PROMPT_HTML=$(curl -fsSL "$BASE/prompt/nb-2026-001")
echo "$PROMPT_HTML" | grep -qi "Shinjuku" || { echo "FAIL: prompt detail missing prompt text in SSR HTML"; exit 1; }
echo "[2] Prompt detail SSR content: PASS"

# 3. Category page contains >= 12 real <a href="/prompt/..."> links
CAT_HTML=$(curl -fsSL "$BASE/category/portraits-selfies")
LINK_CNT=$(echo "$CAT_HTML" | grep -oE 'href="/prompt/[^"]+"' | wc -l | tr -d ' ')
echo "[3] Category page /prompt/ links: ${LINK_CNT}"
[ "$LINK_CNT" -ge 12 ] || { echo "FAIL: category page links < 12 ($LINK_CNT)"; exit 1; }

# 4. /3d and /pricing have independent <title> tags (not homepage fallback)
T_HOME=$(echo "$HOME_HTML" | grep -o '<title>[^<]*</title>' | head -n1)
T_3D=$(curl -fsSL "$BASE/3d" | grep -o '<title>[^<]*</title>' | head -n1)
T_PRICING=$(curl -fsSL "$BASE/pricing" | grep -o '<title>[^<]*</title>' | head -n1)
echo "[4] Titles: home=${T_HOME} | 3d=${T_3D} | pricing=${T_PRICING}"
[ "$T_HOME" != "$T_3D" ] || { echo "FAIL: /3d shares homepage title"; exit 1; }
[ "$T_HOME" != "$T_PRICING" ] || { echo "FAIL: /pricing shares homepage title"; exit 1; }

# 5. Unique og:image across 5 seed prompt pages (5 distinct URLs)
OG_UNIQUE=$(
  for i in 1 2 3 4 5; do
    curl -fsSL "$BASE/prompt/nb-2026-00${i}" | grep -oE 'property="og:image" content="[^"]+"'
  done | sort -u | wc -l | tr -d ' '
)
echo "[5] Unique og:image across nb-2026-001..005: ${OG_UNIQUE}/5"
[ "$OG_UNIQUE" -eq 5 ] || { echo "FAIL: og:image not unique ($OG_UNIQUE/5)"; exit 1; }

# 6. Sitemap covers >= 60,000 URLs
SITEMAP_INDEX=$(curl -fsSL "$BASE/sitemap.xml")
TOTAL_URLS=0
for loc in $(echo "$SITEMAP_INDEX" | grep -oE '<loc>[^<]+</loc>' | sed 's/<loc>//;s/<\/loc>//'); do
  CNT=$(curl -fsSL "$loc" | grep -c '<url>' || true)
  TOTAL_URLS=$((TOTAL_URLS + CNT))
done
echo "[6] Total sitemap <url> entries: ${TOTAL_URLS}"
[ "$TOTAL_URLS" -gt 60000 ] || { echo "FAIL: sitemap count < 60000 ($TOTAL_URLS)"; exit 1; }

# 7. Security headers (HSTS & CSP-Report-Only) + Edge Cache-Control
HEADERS=$(curl -fsSI "$BASE/")
echo "$HEADERS" | grep -qi "strict-transport-security" || { echo "FAIL: missing HSTS header"; exit 1; }
echo "$HEADERS" | grep -qi "content-security-policy-report-only" || { echo "FAIL: missing CSP-Report-Only header"; exit 1; }
echo "$HEADERS" | grep -qi "s-maxage=300" || { echo "FAIL: missing s-maxage=300 edge cache header"; exit 1; }
echo "[7] Security & Edge Cache headers: PASS"

# 8. Sitemap alias returns 301 redirect (never 200 HTML)
ALIAS_CODE=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/sitemap-images.xml")
echo "[8] /sitemap-images.xml HTTP status: ${ALIAS_CODE}"
[ "$ALIAS_CODE" -eq 301 ] || { echo "FAIL: /sitemap-images.xml returned ${ALIAS_CODE} instead of 301"; exit 1; }

# 9. Subscribe & Auth endpoints respond properly
SUB_RES=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/subscribe" -H 'Content-Type: application/json' -d '{"email":"bad-email","consent":true}')
echo "[9] POST /api/subscribe validation HTTP status: ${SUB_RES}"
[ "$SUB_RES" -eq 400 ] || { echo "FAIL: /api/subscribe expected 400 for invalid email, got ${SUB_RES}"; exit 1; }

# 10. Single-source catalog reconciliation (total === published === indexable === verified)
# 2026-12-16 fix: manifest exposes totalCases (harvested shards) while the
# authoritative total/published/indexable metrics live in catalog-audit-report
# (60,224 = 24 seeds + 60,200 harvested). Check the audit report metrics, not
# fields the manifest never carried (old check expected stale schema and
# failed on a clean main deploy).
AUDIT_JSON_METRICS=$(curl -fsSL "$BASE/data/catalog-audit-report.json")
MANIFEST_TOTAL=$(curl -fsSL "$BASE/data/catalog-manifest.json" | grep -o '"totalCases": [0-9]*' | grep -o '[0-9]*')
SEED_TOTAL=$(echo "$AUDIT_JSON_METRICS" | grep -o '"seed_prompts": [0-9]*' | grep -o '[0-9]*')
RECON_TOTAL=$((MANIFEST_TOTAL + SEED_TOTAL))
for FIELD in total_prompts published_prompts indexable_prompts; do
  echo "$AUDIT_JSON_METRICS" | grep -q "\"$FIELD\": 60224" || { echo "FAIL: catalog-audit-report missing $FIELD=60224"; exit 1; }
done
[ "$RECON_TOTAL" -eq 60224 ] || { echo "FAIL: manifest totalCases ($MANIFEST_TOTAL) + seeds ($SEED_TOTAL) != 60224"; exit 1; }
echo "[10] Catalog single-source 60,224 reconciliation (audit metrics + manifest+seeds): PASS"

# 11. Catalog quality audit report accessible and valid
AUDIT_JSON=$(curl -fsSL "$BASE/data/catalog-audit-report.json")
echo "$AUDIT_JSON" | grep -q '"matchesPublishedPrompts": true' || { echo "FAIL: catalog-audit-report category integrity failed"; exit 1; }
echo "[11] Catalog quality audit report: PASS"

# 12. Versioned Read-Only Public API v1 (/api/v1/prompts)
API_V1=$(curl -fsSL "$BASE/api/v1/prompts?limit=3")
echo "$API_V1" | grep -q '"schemaVersion":"1.0"' || { echo "FAIL: /api/v1/prompts missing schemaVersion 1.0"; exit 1; }
echo "[12] Public API v1 (/api/v1/prompts): PASS"

# 13. llms.txt reflects exact 60,224 verified prompt detail pages
LLMS_TXT=$(curl -fsSL "$BASE/llms.txt")
echo "$LLMS_TXT" | grep -q '60,224' || { echo "FAIL: llms.txt missing reconciled 60,224 count"; exit 1; }
echo "[13] llms.txt reconciled count: PASS"

echo "=== ALL 13 AUDIT CHECKS PASSED ==="
