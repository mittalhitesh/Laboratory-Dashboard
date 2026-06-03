# Razorpay Edge Functions

These functions replace the older manual UPI flow with a secure Razorpay flow.

Functions included:

- `razorpay-create-order`
- `razorpay-verify-payment`
- `razorpay-sync-order`

## Required secrets

Set these in your Supabase project before deploying:

- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are used by the functions as server-side environment variables. In hosted Supabase projects they are available automatically. For local serving, make sure they are present in your local function environment too.

For local development in this workspace, the project now expects:

- [supabase/functions/.env.local](C:/Users/Harsh/Downloads/codes/blood-lab/supabase/functions/.env.local)
- [supabase/functions/.env.local.example](C:/Users/Harsh/Downloads/codes/blood-lab/supabase/functions/.env.local.example)

The real local env file is ignored by git through [.gitignore](C:/Users/Harsh/Downloads/codes/blood-lab/.gitignore) so the Razorpay secret stays out of version control.

## Deploy

From this project folder:

```bash
supabase secrets set RAZORPAY_KEY_ID=... RAZORPAY_KEY_SECRET=...
supabase functions deploy razorpay-create-order --no-verify-jwt
supabase functions deploy razorpay-verify-payment --no-verify-jwt
supabase functions deploy razorpay-sync-order --no-verify-jwt
```

If the CLI says `Access token not provided`, authenticate first by either:

```bash
supabase login
```

or by setting:

```bash
SUPABASE_ACCESS_TOKEN=your_personal_access_token
```

This project also includes a helper script:

- [deploy-razorpay-functions.ps1](C:/Users/Harsh/Downloads/codes/blood-lab/deploy-razorpay-functions.ps1)

That script reads [supabase/functions/.env.local](C:/Users/Harsh/Downloads/codes/blood-lab/supabase/functions/.env.local), pushes the Razorpay secrets to Supabase, and deploys all three functions once `SUPABASE_ACCESS_TOKEN` is available in the terminal.

## Test keys

Use your Razorpay test key ID and secret first. Once test mode works, replace them with your live keys in Supabase secrets.
