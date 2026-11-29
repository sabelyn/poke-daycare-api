# Pokemon Daycare API

[![CI](https://github.com/sabelyn/poke-daycare-api/actions/workflows/ci.yml/badge.svg)](https://github.com/sabelyn/poke-daycare-api/actions/workflows/ci.yml)

A Node.js and TypeScript API that uses the public [PokeAPI](https://pokeapi.co) to simulate a Pokemon daycare. Trainers can sign up, leave up to two Pokemon, and log their steps to help them level up and learn new moves. They might even get an egg out of it!

This started as a take-home technical test to build an API that extends the PokeAPI, and then I kept going.

## Highlights

- **Faithful to the games:** Leveling, move learning, and breeding follow Pokemon Crystal's rules, down to the odds and timing of each egg roll.
- **Documented by its own code:** The OpenAPI document is generated from the same zod schemas that validate requests, and the API tests check every response against it.
- **Safe under concurrency:** The tests race signups, registrations, steps, and pickups against each other to make sure nothing gets lost, duplicated, or overwritten.
- **Consistent errors:** Every error has the same JSON format with a code, including PokeAPI outages and timeouts.
- **Layered and testable:** Routers, services, and repositories depend on interfaces through dependency injection. The tests run the real app against an in-memory database.

## Quick Start

You'll need:

- Node.js 22.22.1 or later in the 22.x line, 24.11 or later in the 24.x line, or 26 and up
- pnpm, which you can get with `npm i -g pnpm` or from the [pnpm installation docs](https://pnpm.io/installation)

Then run:

```sh
git clone https://github.com/sabelyn/poke-daycare-api.git
cd poke-daycare-api
pnpm install
pnpm start
```

The API runs at <http://localhost:3000>. Data is saved to `database.sqlite` in the project folder, so delete that file whenever you want to start over. To change the port or where the data is saved, copy `.env.example` to `.env` and edit it.

## API Documentation

With the app running, you can read the docs and try every endpoint in your browser at <http://localhost:3000/api/docs>.

If you'd rather use a REST client like Postman, Insomnia, or Yaak, import the OpenAPI document from <http://localhost:3000/api/openapi.json>.

### A Trip to the Daycare

The examples in the docs are filled in with values that work, so you can follow along just by executing each request:

1. **Look up a Pokemon** with `GET /api/pokemon/{idOrName}` to see which moves it can know.
2. **Sign up** with `POST /api/trainer/register`.
3. **Log in** using the Authorize button, with the username and password you just signed up with.
4. **Leave a Pokemon** with `POST /api/trainer/pokemon`. The example is a female Pikachu, so do it again with `isFemale` set to false if you're hoping for an egg.
5. **Take a walk** with `POST /api/trainer/steps/{stepCount}`. The more steps you log, the better your chances.
6. **Check on your Pokemon** with `GET /api/trainer/pokemon` to list them, or `GET /api/trainer/pokemon/{registrationId}` for one Pokemon's progress.
7. **Pick up a Pokemon** with `DELETE /api/trainer/pokemon/{registrationId}`.

After 2,500 steps, picking up that Pikachu might look like this:

```json
{
  "message": "Sparky looks happy to see you and has grown by 8 levels! It has even learned some new moves! Oh, and we found your pokemon holding this egg. Hope you're ready for parenthood!",
  "pokemon": {
    "name": "Sparky",
    "species": "pikachu",
    "level": 13,
    "moves": ["growl", "tail-whip", "thunder-wave", "quick-attack"]
  },
  "egg": { "species": "pichu" }
}
```

## Design Decisions

For the sake of my time and sanity, I made a few decisions about what this project would and wouldn't do. Maybe one day for funzies I'll flesh it out into a fully-functional daycare backend.

### Game Rules

I had to pick a game version for the sake of consistency, so I went with my favorite: Pokemon Crystal. The breeding rules come from [its disassembly](https://github.com/pret/pokecrystal).

- Only Pokemon 1 through 251 (Generations I and II) are supported.
- When a Pokemon is registered, it only asks for their level, so they start with the minimum experience for it. They gain 1 experience per step.
- An egg's species is the base form of the mother, or of the other parent when one of them is a Ditto. Two Dittos can't breed, and a Nidoran♀ mother's egg has an even chance of being either Nidoran. Base forms from later generations don't count, so a Snorlax egg hatches into Snorlax.
- Two Pokemon first roll for an egg after 150 to 255 steps together, and again every 1 to 256 steps after that. Each roll uses the odds for Pokemon with the same original trainer, which is about 16% for the same species and 4% otherwise. Since experience keeps track of steps, the app works this out at pickup instead of storing anything extra.
- There's nothing involving held items, egg moves, or DVs, which Crystal uses to keep related Pokemon from breeding.

### Basic Authentication

The original prompt suggested returning a token or JWT. I went with HTTP Basic instead because this API is small and stateless, and every client already supports it:

- There's no login endpoint, token expiration, refresh flow, or signing key to manage.
- Passwords are only stored as bcrypt hashes.
- The tradeoff is that the password travels with every request, so a real deployment would need HTTPS, and a leaked header exposes the password itself instead of a token that expires. Each authenticated request also pays for a bcrypt comparison. At a larger scale, or with third-party clients, I'd switch to short-lived tokens.

Authentication is limited to one middleware, so swapping it out wouldn't affect the routes.

### Data Integrity

SQLite keeps setup down to a single command. Every request shares one connection to it, so wrapping a check and an insert in a transaction doesn't work when requests overlap. Rules that have to hold are left to single statements and the database instead:

- A trigger enforces the limit of two Pokemon per trainer.
- The primary key decides who gets a username when two people sign up for it at once.
- Steps are added with one atomic update, so none are lost.
- A pickup only succeeds if it's the one that deleted the Pokemon.

### Working With the PokeAPI

- Species and growth rates are cached in memory until the app restarts, since they rarely change.
- If the PokeAPI is down or sends something unexpected, the response is a 502. If it takes more than 10 seconds, it's a 504.
- If it fails while working out an egg, the Pokemon stays safely checked in so you can try again.

## Development

- `pnpm dev` starts the app and restarts it when a file changes.
- `pnpm test` runs the tests, `pnpm test:watch` reruns them as you work, and `pnpm test:coverage` reports their coverage.
- `pnpm typecheck` checks types.
- `pnpm lint` runs ESLint.

Husky and lint-staged lint and format changes before each commit, and GitHub Actions checks types, lints, and runs the tests on Node 22 and 24.

### Project Structure

- `src/routers` has the routes, along with the zod schemas for their requests and responses.
- `src/services` has the application logic.
- `src/models` has the game rules.
- `src/repositories` has the PokeAPI client.
- `src/data` has the database entities and migrations.
- `src/contracts` has the interfaces between those layers, and `src/container.ts` wires them up.
- `src/middleware` and `src/errors` handle authentication and error responses.
- `src/openapi` generates the API documentation.

### Tech Used

- Node.js, Express, and TypeScript, run with tsx
- SQLite and TypeORM for the database
- axios for PokeAPI requests and node-cache for caching them
- InversifyJS for dependency injection
- zod for validation, with zod-to-openapi and Swagger UI for documentation
- bcrypt for password hashing
- Vitest and supertest for testing
- ESLint, Prettier, Husky, lint-staged, and GitHub Actions

## License

This project is available under the [MIT License](LICENSE).
