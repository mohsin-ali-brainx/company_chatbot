# Deploying company-chatbot-ai (AWS EC2, no domain yet, MongoDB Atlas)

This project is **two apps + one shared static bundle**, not a single Node app:

- `company-chatbot-backend` — NestJS API, runs on port 4000 (pm2), also serves the
  embeddable widget bundle at `/widget-assets` and `/embed/:key`.
- `company-chatbot-frontend` — the operator dashboard (React/Vite SPA). Built with
  `npm run build` → static files in `dist/`. **Nginx serves this directly** — the
  backend does NOT serve the dashboard.
- The widget bundle (`npm run build:widget` → `widget-dist/`) is built from the
  frontend repo but served BY the backend (see `WIDGET_ASSETS_DIR` in `.env`).

So nginx needs two jobs: serve the dashboard's static files, and reverse-proxy
everything else (API, widget, websockets) to the backend on :4000.

Since you don't have a domain yet, we'll access everything by the EC2 public IP,
and add HTTPS/certbot later once you point a domain at it (certbot needs a
resolvable domain — it won't work against a bare IP).

---

## 1. Launch the EC2 instance

- Ubuntu 22.04 LTS, smallest size that isn't the free-tier micro if you can afford
  it (`t3.small` — Node + Mongo-adjacent workloads are memory-hungry; `t2.micro`
  will swap constantly).
- Security group: open inbound **22** (SSH, restrict to your IP if possible),
  **80** (HTTP). Leave 4000/5173 closed — nginx is the only thing the internet
  talks to; it proxies internally to the app on localhost.
- Download the `.pem` key pair, `chmod 400 your-key.pem`.

## 2. Connect and install prerequisites

```bash
ssh -i your-key.pem ubuntu@<EC2_PUBLIC_IP>
```

## 3. SSH key for GitHub + clone

```bash
ssh-keygen -t ed25519 -C "you@example.com" -f ~/.ssh/company-chatbot
cat ~/.ssh/company-chatbot.pub   # add to GitHub → Settings → SSH keys

cat >> ~/.ssh/config <<'EOF'
Host github-company-chatbot
  HostName github.com
  User git
  IdentityFile ~/.ssh/company-chatbot
EOF

sudo mkdir -p /var/www && sudo chown ubuntu:ubuntu /var/www
cd /var/www
git clone git@github-company-chatbot:<org>/<repo>.git company-chatbot-ai
cd company-chatbot-ai
git checkout main   # or whichever branch you're deploying
```

## 4. MongoDB Atlas setup

1. In Atlas, create a free/shared cluster.
2. **Network Access** → add the EC2 instance's public IP (or `0.0.0.0/0` only if
   you accept the risk — prefer the specific IP).
3. **Database Access** → create a user with a strong password, read/write scoped
   to this app's database.
4. Grab the connection string (`mongodb+srv://user:pass@cluster.../company_chatbot`).

## 5. Backend: install, configure, build

```bash
cd /var/www/company-chatbot-ai/company-chatbot-backend
npm install
cp .env.example .env
nano .env
```

Fill in `.env` for production — every value below matters, don't skip any:

```ini
NODE_ENV=production
PORT=4000
MONGODB_URI=mongodb+srv://user:pass@cluster.../company_chatbot
JWT_SECRET=<generate: openssl rand -base64 48>
TRUST_PROXY=1
# nginx is the one proxy hop in front of this app — "1" tells Express to trust
# X-Forwarded-For from it so req.ip / rate-limiting see the real visitor IP.

OPENAI_API_KEY=sk-...            # real key — mock mode won't do real chat/voice
VECTOR_BACKEND=openai
REALTIME_CALL_MAX_DURATION_SECONDS=600

SPA_ORIGIN=http://<EC2_PUBLIC_IP>          # update to https://yourdomain.com later
PUBLIC_APP_URL=http://<EC2_PUBLIC_IP>      # same — this is baked into widget snippets
WIDGET_ALLOWED_ORIGINS=*                   # or a comma list of customer domains
WIDGET_ASSETS_DIR=../company-chatbot-frontend/widget-dist
```

> `SPA_ORIGIN` and `PUBLIC_APP_URL` get baked into CORS rules and the widget
> embed snippet respectively — **when you later add a domain, you must update
> these and restart the backend**, or CORS/widget URLs will keep pointing at
> the old IP.

Build and start under pm2:

```bash
npm run build
pm2 start dist/main.js --name chatbot-backend
pm2 logs chatbot-backend --lines 50   # confirm it boots clean, no MONGODB_URI/JWT errors
```

## 6. Frontend: build both bundles

```bash
cd /var/www/company-chatbot-ai/company-chatbot-frontend
npm install
```

Set the frontend's own env (check `company-chatbot-frontend/.env.example` if one
exists — it needs to know the backend's URL for API calls):

```bash
cat .env.example 2>/dev/null   # check what vars it expects, e.g. VITE_API_URL
nano .env
```

```bash
npm run build:all   # builds both dashboard (dist/) and widget (widget-dist/)
```

`widget-dist/` is what `WIDGET_ASSETS_DIR` in the backend `.env` points at — the
backend serves it directly, nothing more to do for that piece. `dist/` is the
dashboard nginx will serve in the next step.

## 7. Nginx: reverse proxy + static SPA

```bash
sudo nano /etc/nginx/sites-available/chatbot
```

```nginx
server {
    listen 80;
    server_name <EC2_PUBLIC_IP>;   # replace with your domain once you have one

    # Dashboard SPA — static files
    root /var/www/company-chatbot-ai/company-chatbot-frontend/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;   # client-side routing fallback
    }

    # Everything backend-owned: REST API, widget embed, widget-assets, sockets
    location ~ ^/(api|embed|widget-assets|widget\.js|socket\.io) {
        proxy_pass http://localhost:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_cache_bypass $http_upgrade;
    }
}
```

> Double-check the actual URL prefixes your NestJS controllers use (e.g. does
> the API mount under `/api` globally, or are routes like `/auth`, `/threads`
> unprefixed?). If there's no global `/api` prefix, replace that regex with the
> literal top-level route names your controllers register — grep
> `app.setGlobalPrefix` in `main.ts` to check.

```bash
sudo ln -s /etc/nginx/sites-available/chatbot /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default   # avoid the default site conflicting
sudo nginx -t
sudo systemctl restart nginx
```

## 8. Verify

```bash
curl http://<EC2_PUBLIC_IP>/api/health     # or whatever the health route actually is
```

Then in a browser: `http://<EC2_PUBLIC_IP>/` should load the dashboard, and you
should be able to register/log in and see the widget preview.

## 9. Persist pm2 across reboots

```bash
pm2 save
pm2 startup   # run the command it prints (adds a systemd unit)
```

## 10. Later — once you have a domain

1. Point the domain's A record at the EC2 public IP.
2. Update `server_name` in the nginx config to the domain.
3. Update `SPA_ORIGIN` / `PUBLIC_APP_URL` in the backend `.env` to
   `https://yourdomain.com`, then `pm2 restart chatbot-backend`.
4. `sudo certbot --nginx -d yourdomain.com` — this only works once DNS resolves.
5. `sudo systemctl restart nginx`.

---

## Things worth deciding before you go further

- **Voice-call feature**: this needs a *real* `OPENAI_API_KEY` in production
  (no dev-mode mock) and `voiceEnabled` toggled on per company in Settings —
  confirm that's intentional before customers see the phone icon.
- **Secrets**: never commit the real `.env` — confirm `.gitignore` covers it in
  both apps before pushing anything further.
- **Redeploy flow**: for future deploys, the loop is `git pull` → `npm install`
  (if deps changed) → `npm run build` (backend) / `npm run build:all` (frontend)
  → `pm2 restart chatbot-backend`. Worth scripting once you've done it manually
  a couple of times.