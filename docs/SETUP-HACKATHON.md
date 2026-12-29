# Hackathon setup

Requires Node.js 22.13 or newer and npm.

1. Clone https://github.com/Dwightvaughn1/Memnora-BlackBox and run `npm ci`.
2. Review `vite.config.ts`, `.openai/hosting.json` and the D1 migrations in `drizzle/` for the runtime you deploy. Configure authentication and a D1 binding named DB.
3. Run `npm run dev` for the local development server. Run `npm run build` to build the application.
4. Sign in to the hosted workspace. In Connection, save a Meko key and select the intended datapack. The vault requires a stable base64-encoded 32-byte BLACKBOX_VAULT_KEY hosting secret. Keep all keys out of source control.
5. In Workflows, use an existing verified handoff and audit suite if available. Verify and sync the ten results. Open a result to inspect its evidence, replay its policy decision and verify the record.

Run policy tests with `node --experimental-strip-types --test tests/policy.test.mjs` using Node.js 24. Live Meko actions require a valid key and appropriate datapack permissions. Local authentication and hosting bindings require runtime configuration.

For owner-only controls in a self-hosted deployment, set the BLACKBOX_OWNER_EMAIL Cloudflare environment binding to the authorized owner's email. Leave it unset to disable owner controls.
