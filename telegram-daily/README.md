# KK8 Telegram Daily — @kk8bdtbdbot

Minimal Node service. Muse sends daily KK8 update here, server forwards to Giyu on Telegram. Token lives only in Render env, never chat/file.

## Endpoints
- `GET /health` — ok, token_set, chat_id_set (no values)
- `POST /send` — header `X-Send-Secret: <SEND_SECRET>`, body `{"message":"..."}` → `{ok:true,message_id}`
- `GET /getupdates` — header `X-Send-Secret`, returns chat_id/username of people who messaged bot (to find Giyu chat_id after /start)

## Render steps for Giyu (exact)
1. Push this folder to a GitHub repo (e.g. `kk8-telegram-daily`), or use existing repo with Root Directory = this folder.
2. Render Dashboard → New → Web Service → connect repo.
3. Name: `kk8-telegram-daily`, Environment: Node, Build: `npm install`, Start: `npm start`, Plan: Free.
4. Environment variables (Render → service → Environment):
   - `KK8_TELEGRAM_BOT_TOKEN` = token from BotFather for @kk8bdtbdbot (paste only here)
   - `SEND_SECRET` = choose a long random password yourself; tell Muse only via secure entry, never normal chat. Parent agent will arrange secure handoff.
   - `KK8_TELEGRAM_CHAT_ID` = leave empty first deploy.
5. Deploy. Open `https://<service>.onrender.com/health` — should show ok true, token_set true.
6. Telegram: open @kk8bdtbdbot, send `/start`.
7. Tell Muse service URL. Muse calls `/getupdates` with secret, finds chat_id.
8. Add `KK8_TELEGRAM_CHAT_ID` = that chat_id in Render env, redeploy/restart.
9. Muse sends test message via `/send`, then schedules daily ~09:58 Asia/Dhaka to Giyu only.

## Notes
- Free Render sleeps when idle; first request may take ~30-60s. Muse cron should retry once.
- Never log/share token. If token exposed, revoke in BotFather and update Render env only.
- Later: domain server check alerts can use same /send endpoint.
