# Cloudflare Workers PvP Relay (Asia-Pacific Edge)

Zero-cold-start WebSocket relay for **Chronicles of the Shattered Crown** (Online PvP, Co-op Boss Raid, and Hook Wars), powered by Cloudflare Workers + SQLite-backed Durable Objects (100% Free-plan compatible, no credit card required).

- **Pinned region**: `locationHint: "apac"` (Singapore / Asia-Pacific hub)
- **WebSocket endpoint**: `wss://<your-worker>.workers.dev/ws`
- **Health check**: `https://<your-worker>.workers.dev/health`

## Deploy in 3 Steps

From the project root in PowerShell or terminal:

```powershell
cd cloudflare-worker
npx wrangler login
npx wrangler deploy
```

1. `npx wrangler login` opens your browser once to sign in to a free Cloudflare account (`cloudflare.com` — no card needed).
2. `npx wrangler deploy` publishes the Worker and prints your live URL, e.g.:
   `https://shattered-crown-pvp.<your-subdomain>.workers.dev`
3. Paste that URL (or share it back) so `DEFAULT_PVP_SERVER_URL` in `src/pvp/pvp.js` can be updated to:
   `wss://shattered-crown-pvp.<your-subdomain>.workers.dev/ws`

> **Note**: Keep `server.js` at the repo root for local Wi-Fi LAN hosting and automated tests.
