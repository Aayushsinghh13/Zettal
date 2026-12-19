# Zettal

Exchange skills in one-to-one sessions. Add what you teach to your profile, post what you want to learn, then find a partner and schedule a lesson.

![Zettal skill search](docs/home.png)

## How exchanges work

- Search both directions. If you teach React and want Spanish, results show members who want React and offer Spanish.
- Dashboard suggestions show 50% for a one-way match and 100% for matching both sides. Scores use exact skill names, ignoring case.
- Accept a request before chatting, calling or proposing a session. Times display in the viewer's local time.
- Direct swaps are free. Members start with two credits. For a credit lesson, the learner selects the payment option when scheduling. After 30 minutes, both participants confirm completion and one credit moves to the teacher. Credits are checked at settlement and are not reserved when booking.
- Review completed lessons and optionally endorse a demonstrated skill. Endorsements reflect peer feedback only.
- Save profiles, track streaks and session hours, and join public member discussion groups. The leaderboard counts completed sessions.
- Block or report a match under **Dashboard → People**. Reports are stored in the MongoDB reports collection for manual review. Blocking restricts future messages and signaling. End an existing peer call separately.

![Dashboard with a test account](docs/dashboard.png)

## Local development

Use Node.js 22.13 or compatible, npm and MongoDB. Run these commands from the repository root.

```sh
npm ci --prefix server
npm ci --prefix client
```

Create `server/.env` with your own database URI and a random JWT signing secret. Credit transfers require a replica set or a transaction-capable hosted MongoDB cluster.

```dotenv
DB_URL=mongodb://127.0.0.1:27017/zettal?replicaSet=rs0
JWT_SECRET=replace-with-a-long-random-secret
PORT=8000
```

Run `npm start --prefix server` and `npm run dev --prefix client` in separate terminals. Open the URL printed by Vite.

- Set `VITE_SERVER_URL` in `client/.env` to the API origin without a trailing slash or /api. It defaults to http://localhost:8000.
- For Google sign-in, set `GOOGLE_CLIENT_ID` on the server and `VITE_GOOGLE_CLIENT_ID` on the client to the same OAuth client ID.
- Optional AI plans use a locally running Ollama model. Set `LOCAL_PLAN_MODEL` on the server to an installed model name. The server sends the skill to the loopback generation endpoint on port 11434. A labeled practice guide is available without a model.
- Deploy the frontend with a fallback to index.html for client routes. Use HTTPS for camera and microphone access and proxy Socket.IO alongside the API. Deploy both halves together because sockets require a token.

## Production deployment

[Set up the Render service](https://dashboard.render.com/blueprint/new?repo=https://github.com/Aayushsinghh13/Zettal) with the included render.yaml. Supply DB_URL through the host's secret settings using a dedicated database user and a transaction-capable MongoDB database. Allow database connections from the service's outbound addresses. Keep all credentials out of Git.

The production server serves client/dist and handles React routes, /api and Socket.IO on one origin. Leave VITE_SERVER_URL unset for this setup. If using separate hosts, set CLIENT_ORIGIN on the server to the exact frontend origin. Check /healthz for database readiness. Email login works without Google settings.

## Architecture

```mermaid
flowchart LR
  A[React and Vite] -->|REST| B[Express]
  A <-->|Chat and signaling| C[Socket.IO]
  B --> D[(MongoDB)]
  C --> D
  A <-->|WebRTC media| E[Partner browser]
```

## Optional AI plans

Set GEMINI_API_KEY only in the server environment. GEMINI_MODEL defaults to gemini-3.1-flash-lite. Members must opt in and confirm eligibility before the server sends a skill, level and duration. The response labels generated plans and distinguishes fallback guides. Review regional, audience and data-use requirements before changing providers or eligibility.

## Checks

```sh
npm run build --prefix client
npm run lint --prefix client
npm test --prefix server
```

The integration test needs both dependency sets and the mongod executable on PATH. It starts a temporary local replica set and API, uses three test accounts, then removes its temporary database. It covers search, chat isolation, scheduling, credit settlement, reviews, endorsements, groups, blocking and the offline practice guide.

## Next steps

Test camera and microphone calls across different networks, configure a TURN relay for restrictive networks, build a moderation inbox for reports and add credit reservation before booking.
