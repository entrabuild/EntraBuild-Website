# EntraBuild Super Admin — setup

Everything works without these settings (the website still runs). Each step switches on more of the Super Admin.
Where: **Vercel → entrabuild-website → Settings → Environment Variables → add → Save**, then **Deployments → ⋯ → Redeploy**.

## 1. Login (already done)

```
SUPERADMIN_USERS  = salvin:YourPassword,shalini:HerPassword
SUPERADMIN_SECRET = any long random text
```

## 2. Database — Leads, Chats, Visitors, Team & roles, Approvals, Activity log

```
Vercel → entrabuild-website → Storage → Create Database → Upstash for Redis → Free → Create
→ Connect to project (adds KV_REST_API_URL and KV_REST_API_TOKEN by itself) → Redeploy
```

## 3. Weekly report — every Monday 9:00 am to you and Shalini

```
RESEND_API_KEY = (free key from resend.com → API Keys)
REPORT_EMAILS  = salvin@entraiot.com, shalini@entraiot.com
REPORT_FROM    = EntraBuild <report@entrabuild.in>   (after adding entrabuild.in in Resend → Domains)
CRON_SECRET    = any long random text
```

## 4. AI (already done — the free Groq key)

```
GROQ_API_KEY = (your existing key)   → AI lead scores, reply drafts, project plans, "Explain simply"
```
Without it, everything still works with simpler built-in answers.

## Roles

| Role | Can do |
|---|---|
| Owner (Vercel) | Super admin, can't be removed in the console |
| Super admin | Everything: publish, approve, team & roles, delete, activity log, report |
| Admin | Leads and chats (status, owner, notes, reply drafts, CSV). Website changes go for approval |
| Viewer | Look at leads, chats and visitor numbers only |

Five wrong passwords lock that connection for 15 minutes. Switching a member off, changing their role or password logs them out at once.
