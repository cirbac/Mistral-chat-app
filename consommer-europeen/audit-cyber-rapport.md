# Audit cybersécurité — 2026-11-29

## Findings (2)
- **[HIGH]** live header nosniff MANQUANT
- **[MEDIUM]** live header HSTS MANQUANT

## OK (16)
- ✅ npm audit: 0 critical/high (0 moderate, 0 low)
- ✅ scan secrets: 179 fichiers scannés, aucun pattern trouvé
- ✅ local /api/admin/groupe sans token → 403
- ✅ local /api/produits sans token → 404
- ✅ local /api/admin/import sans token → 403
- ✅ local GET /api/admin/ajouts sans token → 403
- ✅ live /api/admin/groupe sans token → 403
- ✅ live /api/produits sans token → 404
- ✅ live /api/admin/import sans token → 403
- ✅ live GET /api/admin/ajouts sans token → 403
- ✅ live header CSP présent
- ✅ live header X-Frame-Options présent
- ✅ live header Referrer-Policy présent
- ✅ rate-limit actif (100000/min)
- ✅ 404 propre sans stack trace
- ✅ live /healthz OK
