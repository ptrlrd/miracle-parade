# Miracle Parade Ansible

Playbooks for the Miracle Parade box, laid out like Spire Codex's. Images are built by CI and pulled here; nothing is compiled on the server.

Everything sensitive (SSH key, username, the server's address, app secrets) lives in 1Password and is fetched at run time by `bin/op-ansible`. Nothing secret or identifying is in git.

## The box

One machine, 2 GB. It runs:

- `miracleparade-db`, `miracleparade-backend`, `miracleparade-frontend`, `miracleparade-backup` (`docker-compose.prod.yml`)
- `web-server`: nginx as a standalone container on the shared `nginx_web-network`, listening on port 80 behind Cloudflare (`templates/nginx.conf.j2`)
- `alloy`: logs and metrics to the homelab (`docker-compose.monitoring.yml`)

Cloudflare terminates HTTPS. Restrict inbound port 80 to Cloudflare's ranges at the cloud firewall.

## 1Password items

The references below are the defaults in this folder. Create the items with these names, or change the references to match yours.

| Reference | Used by |
|---|---|
| `op://Miracle Parade/Server/private key`, `/user`, `/ip` | `bin/op-ansible`, `inventory.yml.tpl` |
| `op://Miracle Parade/Server/monitor ip` | `sync-config.yml` (who may read `/metrics`) |
| `op://Miracle Parade/Database/password` | `files/.env.tpl` |
| `op://Miracle Parade/App/secret key` | `files/.env.tpl` (48+ random characters) |
| `op://Miracle Parade/Discord/...` | `files/.env.tpl` (client id, client secret, guild id, role admin, role editor, review webhook url) |
| `op://Spire Codex/Monitoring/...` | `monitoring-install.yml` (Loki URL, remote-write URL, Access service token) |

The `Spire Codex/Monitoring` names are a guess at where those four values live today: check them before running `monitoring-install.yml`.

## First deploy

```bash
cd infrastructure/ansible
./bin/op-ansible playbooks/ping.yml
./bin/op-ansible playbooks/bootstrap.yml          # docker, repo, network, swap
./bin/op-ansible playbooks/sync-secrets.yml       # .env from 1Password
./bin/op-ansible playbooks/sync-config.yml        # nginx config + web-server container
./bin/op-ansible playbooks/install-autodeploy.yml # the deploy script
./bin/op-ansible playbooks/deploy.yml             # pull images, start everything
./bin/op-ansible playbooks/import-data.yml -e data_file=/path/to/import-release.json
./bin/op-ansible playbooks/import-data.yml -e data_file=$PWD/../../backend/seed/news.json
./bin/op-ansible playbooks/verify.yml
./bin/op-ansible playbooks/monitoring-install.yml
```

CI must have pushed both images to Docker Hub before `deploy.yml` (merge to `main`, or run the workflow once).

## Day to day

| Playbook | When |
|---|---|
| `deploy.yml` | After CI pushed new images. Pulls main, pulls images, recreates backend + frontend, waits for health, reloads nginx. |
| `rollback.yml` | The last deploy was bad. Goes back to the previous image pair. Does not undo a database migration. |
| `restart.yml` | Recreate containers without pulling (after `sync-secrets.yml`). |
| `verify.yml` | Smoke test through nginx on the box. |
| `tail-logs.yml` | Recent container logs. |
| `sync-config.yml` | After editing the nginx template. |
| `sync-secrets.yml` | After rotating a secret or adding a variable to `files/.env.tpl`. |
| `install-autodeploy.yml` | After editing `files/autodeploy.sh`. |
| `import-data.yml` | After a game update: load the new data file. |

On the box itself, as on the Spire Codex box:

| Command | What it does |
|---|---|
| `deploy` | Alias for `~/miracleparade-startup.sh`, which runs `./tools/startup.sh release` in the repo: pull images, recreate backend and frontend, wait for health, reload nginx, even when the commit did not change. |
| `./tools/startup.sh` | Deploy only if `main` moved. |
| `./tools/startup.sh rollback` | Put the previous images back without touching git. |
| `./tools/startup.sh --bypass` | Release by hand: skip the deploy script, leave git alone, pull and recreate in place. |
| `stats` | Alias for `docker stats --no-stream`. |

The log is `/var/log/miracleparade-autodeploy.log`. `install-autodeploy.yml` installs the script, the shortcut and both aliases.

## GitHub settings the CI needs

- Secrets `DOCKERHUB_USER` and `DOCKERHUB_TOKEN`.
- A self-hosted runner with Docker for pushes to `main` (pull requests run on GitHub-hosted runners).
- The Docker Hub repository `ptrlrd/miracle-parade` (one repository; tags are `backend-<sha>`, `frontend-<sha>`, `backend-latest`, `frontend-latest`).
