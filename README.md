# Iron Azi

[![ci](https://github.com/Amirkt20/iron-azi/actions/workflows/ci.yml/badge.svg)](https://github.com/Amirkt20/iron-azi/actions/workflows/ci.yml)

A home-gym fitness app with a calorie counter and a 3D coach you design yourself.

**[Open the app](https://amirkt20.github.io/iron-azi/)**: no account needed, and your diary stays on your own device.

![Today: calories on the bar, with the coach](docs/today.jpg)

- **Log food your way.** Type "three Subway sandwiches", pick from 7,600 foods, or photograph the plate.
- **Set a goal weight and a date.** The app tells you the most you can eat in a day to be there on time, and checks that number again whenever you step on the scale. If the date is too soon to be safe, it says so and gives the earliest one that isn't.
- **See where you stand.** Every day, week and month against your own limit, with the estimated change in weight and the whole way to your goal.
- **Train at home.** 41 bodyweight and dumbbell moves, each shown by your coach, with the muscles it works and what it burns for you. Guided sessions keep the time.
- **Build your coach.** Woman or man, young or old, 21 hairstyles, beards, glasses, clothes and a name. The coach does every move live in 3D.
- **Works offline** and installs on a phone or a laptop.
- **Runs anywhere.** As a plain website for one person, or as a system that scales on Kubernetes for many.

| Your day | A goal with a date | Every move, live | Your month |
|---|---|---|---|
| ![Today on a phone](docs/phone-today.jpg) | ![The most to eat in a day to reach 68 kg on time](docs/phone-goal.jpg) | ![A reverse lunge by the coach](docs/phone-train.jpg) | ![Progress by month](docs/phone-progress.jpg) |

![Designing a coach](docs/coach.jpg)

## Start it

### Just the app

You need Node.js.

```bash
npx serve web
```

Open the address it prints. There is no server behind it: the diary stays in that browser, and everything works except meal photos and AI estimates.

### A link for your friends

GitHub hosts the page for free. In the repository's **Settings → Pages**, choose **Deploy from a branch**, then `gh-pages` and `/ (root)`. That branch is a copy of `web/`. After a change, refresh it:

```bash
git subtree push --prefix web origin gh-pages
```

Nobody needs an account. Each diary stays on the phone or computer it was written on. With GitHub's free plan the repository has to be public.

### The whole system

Accounts with a name and password, the same diary on every device, and meal photos. You need Docker with Compose.

```bash
cp infra/.env.example infra/.env          # then set POSTGRES_PASSWORD (openssl rand -hex 24)
docker compose -f infra/compose.yaml up -d --build
```

Open <http://localhost:8080> and create an account.

| To get | Do this |
|---|---|
| Meal photos and free-text estimates | Put `ANTHROPIC_API_KEY` in `infra/.env`, then add `--profile ai` before `up` |
| "Continue with Google" | Create an OAuth client, fill `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and register `<PUBLIC_URL>/api/auth/google/callback` |
| More API copies while it runs | `docker compose -f infra/compose.yaml up -d --scale api=4 --no-recreate` |
| A read replica of the database | Set `DATABASE_REPLICA_URL` in `infra/.env`, then add `--profile replica` before `up` |
| Your family's phones | Put it behind a domain with HTTPS, set `PUBLIC_URL`, open it on the phone and choose "Add to Home Screen" |

## How it fits together

```mermaid
flowchart LR
  P[Phones and laptops<br>offline copy, retry queue] -->|HTTPS| W[web ×2<br>nginx: page, gzip,<br>rate limit, load balancing]
  W -->|two random copies,<br>least busy wins| A[api ×2…20<br>stateless Node.js]
  A -->|writes| D[(PostgreSQL<br>diary in 32 partitions)]
  D -.->|streaming replication| R[(read replica)]
  A -->|reads| R
  A <-->|sessions, counters| C[(Redis)]
  A -->|photo job| Q[[Redis stream]]
  A -->|photo| S[(S3 bucket)]
  Q --> K[worker ×0…15]
  K --> S
  K -->|one call per photo| AI[Claude API]
  K -->|answer, kept for minutes| C
```

- `web/`: the page. Plain JavaScript modules, no build step. All calorie maths runs on the phone, so most taps never touch the server.
- `server/`: the API, the photo worker and the database migrations, one image with three commands.
- `infra/`: Docker Compose, nginx, and Kubernetes objects (`base`, `local`, `production`).
- `tests/`, `server/test/`: what is checked on every change (`.github/workflows/ci.yml`).
- `tools/`: how the coach was made. The bodies and clothes are modelled in Python (`tools/people`), the films and pictures are taken from the live 3D coach. Only needed if you change the coach (Python with playwright, numpy, numba, scipy, scikit-image, fast-simplification and Pillow, plus Chrome and ffmpeg).

## What makes it scale

| Idea from large-scale IT and cloud computing | Where it is in this project |
|---|---|
| **Stateless services, horizontal scaling** | The API keeps nothing about people in memory. A sign-in made on one copy works on every other, so copies come and go freely (`server/src/app.js`, `auth.js`) |
| **Load balancing** | nginx picks two copies at random and uses the less busy one. DNS is asked again every 5 seconds, so new copies join while it runs (`infra/docker/nginx.conf.template`) |
| **Elasticity** | The API scales from 2 to 20 copies on CPU (HPA). Photo workers scale from 0 to 15 on the length of the queue (KEDA), so nobody pays for idle workers |
| **Partitioning** | The diary is split into 32 hash partitions by person. Every query names the person and touches one partition, so partitions can later move to other servers |
| **Replication and consistency** | Diary reads go to a replica, writes to the primary. A device sends the version of its newest change, and a replica that has not caught up is skipped: you always read your own writes |
| **Asynchronous work** | A photo takes seconds to read, so the API only queues it and answers at once. Jobs are delivered at least once. A worker renews its claim while it works, so only a dead worker's job is taken over by another, and handling one twice is harmless |
| **Back-pressure and load shedding** | The queue has a maximum length. A copy with more than `MAX_AT_ONCE` requests answers "busy, try again in 2 seconds" at once instead of making everybody wait |
| **Graceful degradation** | Without Redis the diary keeps working and guess limits fall back to each copy. Without the primary the replica still answers reads. Without Claude you type the calories yourself. Without a connection the phone keeps logging |
| **Offline first, merging** | Changes wait on the phone and are sent as small patches. The database merges them inside one statement, so two phones can change the same day and lose nothing |
| **Caching** | Films, fonts and 3D files are cached for a week and suit a CDN. Text files are compressed once at build time. Sessions are cached in Redis, equal text estimates are shared between people |
| **Zero-downtime releases** | A copy that must stop first reports "not ready", keeps answering while the balancer moves on, then finishes its requests. Migrations take a database lock, so only one copy runs them |
| **Observability** | JSON logs with one request ID from nginx to the API, Prometheus metrics on a separate port, health checks for "alive" and "ready" |
| **Infrastructure as code** | Compose for one machine, Kustomize overlays for a laptop cluster and for production, and automatic checks for all of it |

## Measured

These numbers come from a sandbox with two processor cores that also ran PostgreSQL with a replica, Redis, nginx and the load generator. To make scaling visible, every API copy was held to a tenth of a core. They show the shape, not the ceiling of a real cluster.

1,500 people with 60 days of diary each; 900 of them active, about one action a second:

| API copies | Answered per second | Told to retry per second | 95% faster than |
|---|---|---|---|
| 1 | 477 | 148 | 1,130 ms |
| 2 | 831 | 0 | 55 ms |
| 4 | 837 | 0 | 5.3 ms |

A rush with all 1,500 people and about four actions a second each: 372 answers a second with 1 copy, 655 with 2, and 2,412 with 4, where nobody was turned away.

| What was broken on purpose (3 copies, 500 people) | Requests | Failed |
|---|---|---|
| Two copies replaced one after the other | 16,896 | 0 |
| One copy killed without warning | 16,760 | 3 (the app sends those again) |
| Redis gone for 10 seconds | 16,761 | 0 |

48 photos, with a stand-in for Claude that takes 4 seconds each: 48.7 s with one worker, 24.8 s with two, 12.8 s with four.

Repeat it against your own installation:

```bash
cd server && npm ci
export DATABASE_URL=postgres://…                              # the database of a test installation
node tools/seed.mjs --users 1500 --days 60 --out sessions.json
node tools/loadtest.mjs --url http://localhost:8080 --sessions sessions.json --people 900 --seconds 30
node tools/seed.mjs --clean
```

## On Kubernetes

On a laptop, with minikube:

```bash
minikube start && minikube addons enable metrics-server
eval $(minikube docker-env)                                   # build straight into the cluster
docker build -f infra/docker/server.Dockerfile -t iron-azi/server:dev .
docker build -f infra/docker/web.Dockerfile -t iron-azi/web:dev .
kubectl apply -k infra/k8s/local
kubectl -n iron-azi rollout status deploy/web
kubectl -n iron-azi port-forward svc/web 8080:80              # then open http://localhost:8080
kubectl -n iron-azi get hpa -w                                # watch it scale during a load test
```

With kind, use `kind load docker-image iron-azi/server:dev iron-azi/web:dev` instead of the `eval` line.

For a real cluster, use a managed PostgreSQL with a replica, a managed Redis and an S3 bucket. `infra/k8s/production/kustomization.yaml` starts with the three things to do before the first deploy.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL`, `REDIS_URL` | | Required |
| `DATABASE_REPLICA_URL` | | Answers diary reads when set |
| `PUBLIC_URL` | `http://localhost:8080` | The address people type. With `https://` the cookies are marked secure |
| `DB_POOL` | 10 | Database connections per API copy |
| `MAX_AT_ONCE` | 300 | Requests at the same moment before a copy says "busy" |
| `DRAIN_MS` | 0 | How long a stopping copy keeps answering while marked "not ready" |
| `SESSION_DAYS` | 60 | How long a sign-in lasts |
| `API_RATE` (nginx) | `50r/s` | Requests per second per address |
| `ANTHROPIC_API_KEY`, `CLAUDE_MODEL` | , `claude-sonnet-5-6` | Photo and text estimates |
| `AI_PER_USER_DAILY`, `AI_TOTAL_DAILY` | 40, 2000 | Limits that keep the bill predictable |
| `AI_QUEUE_MAX`, `WORKER_CONCURRENCY` | 500, 4 | Longest queue, and photos per worker at the same time |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT` | | Where photos wait. Without a bucket they wait in Redis |

## Privacy and security

- Passwords are stored as salted scrypt hashes, session tokens only as hashes. Guessing is slowed down per name and per address.
- A photo is erased as soon as it has been read or given up on. As a safety net, photos in Redis expire after 15 minutes. Give an S3 bucket a one-day lifecycle rule for the same reason.
- Every database statement names the person it is for. Deleting an account removes the diary, foods, sessions and sign-in links.
- The page allows no foreign scripts, and requests from other sites are refused.
- Containers run without root rights, on read-only file systems, and the cluster only opens the paths that are needed.
- Diaries are health data. If you offer this to others, read up on your duties first (in the EU: GDPR), and turn on encrypted backups.

## Checked, and not checked

Checked here: `node --test tests/*.test.mjs` (calculations, English and Persian sentences, every hairstyle, hat, beard and outfit on both bodies) and `cd server && npm test` (two API copies, a worker, real PostgreSQL with a replica, real Redis, an S3 stand-in, a Claude stand-in and a Google stand-in). The page was used from sign-up to a workout in Chrome at phone, tablet and laptop size and in WebKit, the engine Safari is built on. The nginx configuration was run and load-tested outside a container, the Compose file was validated, and the Kubernetes objects were checked against the official schemas for 1.31 and 1.37.

The CI workflow also builds the container images, starts the whole system and signs up a person through the load balancer. Not checked: a real cluster, a real Google sign-in and a real Claude key.

## Good to know

- Calorie numbers are estimates. The limit uses the Mifflin-St Jeor formula (Schofield under 18), exercise uses the 2024 Compendium of Physical Activities minus resting energy, and 7,700 kcal is counted as one kilo of body fat.
- With a goal weight and a date, the daily maximum is the amount that leads there exactly when a lighter body also needs less (the idea behind the NIH Body Weight Planner, in its simplest form). Food you earn by training comes on top.
- The plan never asks for more than about 1% of body weight a week, or two thirds of that at a healthy weight and from 65. It never goes below 1,200 kcal for women and 1,500 for men, and there are no weight-loss goals for minors, during pregnancy or at a low weight. It does not replace a doctor.

## Licence

The code, the coach, the films and the pictures are free to use under the [MIT licence](LICENSE). Fonts, food data and the 3D library are other people's work, with their own licences: see `web/licenses/`.
