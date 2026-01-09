Seed script

Usage:

- Make sure your `server/config/default.json` contains `dbUrl` pointing to your test/development MongoDB.
- Run:

```powershell
cd server
npm run seed
```

This creates a default admin user (phone: 777000000, password: admin1234), a filial `main`, default settings and contacts.

NOTE: This script is intended for development/testing only. Do NOT run against production DB without review.
