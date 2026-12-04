# Feature: local-stack

Objective: first stage of a URL shortener to practice GitHub Actions and Azure, running locally only. Branch: `feat/local-stack`. Delivery: `ask-on-risk` (no remote yet). Tests: Vitest (`pnpm test`), `pnpm typecheck`.

## Specs

Items marked (assumption) were not requested explicitly.

- S1 Monorepo with pnpm workspaces, Node.js + TypeScript: `apps/api`, `apps/worker`, `apps/functions`, `packages/shared`. Fastify, Drizzle, PostgreSQL, Azure Storage Queue (Azurite locally), Vitest.
- S2 API creates links: `POST /links` `{url, expiresAt?}` returns 201 `{code, url, shortUrl, expiresAt}`. Non http(s) URL or past `expiresAt` returns 400 (assumption).
- S3 API redirects: `GET /:code` returns 302 and publishes a click event. Unknown code 404; expired or inactive 410. A slow or failing queue never breaks the redirect (assumption). `GET /health` returns 200.
- S4 Worker consumes click events and stores them. Redelivery does not duplicate; invalid messages, or those delivered more than 5 times, move to `clicks-poison` (assumption).
- S5 Azure Function with timer trigger, nightly: deactivates expired links and generates the daily click summary (previous UTC day). Safe to run twice.
- S6 Everything runs locally: Docker Compose for PostgreSQL, Azurite, API and worker; the function runs with Core Tools. README explains how.
- Out of scope: Azure resources, GitHub Actions workflows, IaC, AKS.

## Tasks

- [x] T1 Workspace, event contract, database schema and migrations (S1) — inline; typecheck clean, no test seam (schema/config)
- [x] T2 API (S2, S3) — inline; RED 11 failed, GREEN 12 passed
- [x] T3 Worker (S4) — inline; RED 4 failed, GREEN 4 passed
- [x] T4 Nightly function (S5) — inline; RED 3 failed, GREEN 3 passed
- [x] T5 Compose, Dockerfiles, README (S6) — inline; images build, migrations apply, API and function smoke OK; queue end-to-end covered by T6
- [x] T6 Replace Service Bus with Storage Queue (S1, S4, S6) — inline; RED 4 failed, GREEN 27 passed; full local flow verified (redirect, click stored, API survives dropped connections)

## Log

- L1 (2026-12-04) "Quiero hacer un repositorio (mini project)  para practicar github actions y azure. Que tipo de sistema me recomiendas. Considera que usare ACR, container apps, github actions. Posteriormente probar desplegarlo en aks." / "Con Node.js y TypeScript" / "Aguanta, se podria agregar alguna funcion o algo para yo tener que levantarlo en azure functions?" / "Sí, crea el esqueleto de la primera etapa con la función."
- L2 Route: inline for all tasks (no parallel units, no context pressure).
- L3 (2026-12-04) "Demoras mucho en desarrollar la app. Parece que lo hiciste muy complejo... No habia una mas simple? Recuerda que solo lo quiero para practicar" / "sí, simplificalo con Storage Queue"
- L4 Verifier found B1 (non-ASCII redirect) and B2 (idle connection crash); fixed in f0b8215, RED 4 failed, GREEN 23 passed.
- L5 T6 not reviewed by an independent verifier (user asked to simplify). Verifier advisories on logging, shutdown time and missed nightly runs remain open.
