# Backend — ICPC Hub

الـ API (Express) وقاعدة بيانات Neon Postgres وبنك المسائل.

```bash
cd backend
cp .env.example .env      # DATABASE_URL · JWT_SECRET · ALLOWED_ORIGINS
npm ci
npm run dev               # http://localhost:8787
npm test
```

- `src/` كود الـ API ومحرك التصحيح وكشف التشابه وطبقة قاعدة البيانات (`db.js`, `authService.js`)
- `neon/migrations/` ميجريشنات قاعدة بيانات Neon Postgres (`0001_schema.sql` حتى `0013_v070_additions.sql`)
- `data/problems/` بنك المسائل الأساسي (20 مسألة)
- `tools/bank/` دفعات بنك المسائل الكاملة وأدوات التحقق

تفاصيل الـ API في [`backend.md`](backend.md) وتفاصيل النقل في [`NEON-MIGRATION.md`](NEON-MIGRATION.md).
