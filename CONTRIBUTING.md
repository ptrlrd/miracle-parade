# Contributing to Miracle Parade

Thanks for helping. There are two ways to contribute: to the wiki's content, and to the code.

## Wiki content

No code needed. Sign in on [miracleparade.com](https://miracleparade.com) with Discord, no role required, and you can:

- correct a fact or a name on any entry,
- add notes and sections to an entry (Markdown),
- add an entry a game update introduced,
- write or improve a guide.

Your suggestion is checked by an editor before it appears; editors' own changes are published at once. Write only what you have seen in the released game, in your own words. Do not paste text or images from the game or from other sites.

## Code

### Getting started

1. Fork the repository and create a branch from `main`.
2. Run it locally: see [Running Locally](README.md#running-locally).
3. Make your change, run the checks, open a pull request.

### What to contribute

- **Bug reports**: open an issue with the page or endpoint, what you expected and what happened.
- **Frontend changes**: pages live in `frontend/app/[locale]`, shared UI in `frontend/app/components`. Every visible string goes in `frontend/messages/eng.json`. A locale file (`frontend/messages/<code>.json`) holds only the strings translated so far; anything missing shows in English. `npm run messages:missing` in `frontend` counts what each locale lacks, `npm run messages:missing -- fra --out todo.json` writes the English text still to translate as a flat `{ "dotted.key": "text" }` file, and `npm run messages:missing -- fra --merge done.json` merges a translated file of the same shape back in, refusing entries whose placeholders or tags differ from English.
- **API changes**: public routes are in `backend/app/routes/public.py`. A public route needs a `description=` and a test.
- **Data model changes**: field definitions are in `backend/app/kinds.py` and must stay in step with `frontend/types/game-data.ts`. Schema changes need an Alembic migration.

### Code style

- No comments or docstrings in code. Names and structure carry the meaning; explanations go in the pull request.
- Backend: `ruff check .` and `ruff format .` must pass.
- Frontend: ESLint and the TypeScript check must pass. Colors come from the tokens in `frontend/app/globals.css`, never from hex values in components.

### Testing your changes

CI runs the same checks, so run them before a pull request:

```bash
docker compose exec api pytest
docker compose exec api ruff check .
docker compose exec api ruff format --check .

cd frontend
npm run lint
npm run typecheck
npm test
```

### What must never be committed

- Game art, screenshots that show it, and game data files.
- Secrets, `.env` files, server addresses.

CI rejects a pull request that contains them.

## License

Contributions are accepted under the project's [PolyForm Noncommercial 1.0.0](LICENSE.md) license - by opening a PR you agree your contribution is licensed under the same terms as the rest of the code. Noncommercial use, modification, and redistribution are all permitted; selling the software is not.

Game data (neighbors, creatures, furniture, etc.) belongs to **HoYoverse** and is served here as a community reference under fair-use / educational terms. See [API_TERMS.md](API_TERMS.md) for the hosted API's usage policy.
