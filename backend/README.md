# Backend — ICPC Hub

الـ API (Express) وقاعدة بيانات Supabase وبنك المسائل.

```bash
cd backend
cp .env.example .env
npm ci
npm run dev     # http://localhost:8787
npm test
```

- `src/` كود الـ API ومحرك التصحيح وكشف التشابه
- `supabase/` migrations وseed واختبارات RLS
- `data/problems/` بنك المسائل المحلي
- `tools/bank/` أدوات بنك المسائل

تفاصيل الـ API في [`backend.md`](backend.md).
