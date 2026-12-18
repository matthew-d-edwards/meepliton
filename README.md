# Meepliton

Browser-based multiplayer board game platform for a small group of friends. Live at meepliton.com.

## Running locally

Prerequisites: .NET 10 SDK, Node 20, Docker Desktop

```bash
dotnet run --project src/Meepliton.AppHost
```

- Frontend: http://localhost:5173
- API: http://localhost:5000
- Aspire dashboard: http://localhost:15888

## Adding a new game

```bash
git checkout -b add-{gameid}-game
./scripts/new-game.ps1 -GameId {gameid} -GameName "{Name}"
# Implement TODOs, then:
git add src/games/Meepliton.Games.{Name}/ apps/frontend/src/games/{gameid}/
git commit -m "Add {Name} game module"
gh pr create --title "Add {Name}" --base main --web
```

## Building a game without code

Anyone can build a board or card game in the Workshop, the no-code builder at **Game designer** in the site menu. Games are stored as data and run by a shared engine, so no code is written.

- [Designer guide](docs/designer-guide.md): how to build, test and share a game.
- [Engine contract](docs/specs/engine-core-format.md): the exact format the engine runs.
- Check a game from the command line: `dotnet run --project tools/gamecheck -- <definition.json> [games] [seed]` plays random games and reports dead ends.
- Regenerate the example art with `node tools/art/all.cjs` (see `tools/art/README.md`).

## Claude AI help

Open Claude Code in this folder (`claude`) and use:

| Command | Purpose |
|---|---|
| `/scaffold-game` | Guided walkthrough to create a new game |

Attach skill files from `.claude/skills/` for deeper context:

| Skill file | When to use |
|---|---|
| `NEW-GAME.md` | Designing and building a new game |
| `GAME-MODULE.md` | Implementing game rules and frontend |
| `PLATFORM.md` | Platform architecture, auth, SignalR, database |
| `THEME.md` | Design tokens, CSS patterns |
| `GIT-WORKFLOW.md` | Git and GitHub help |

## Repository layout

```
src/                        .NET solution
  Meepliton.AppHost/        Local dev orchestration (.NET Aspire)
  Meepliton.Api/            ASP.NET Core API + SignalR hub
  Meepliton.Contracts/      IGameModule, IGameHandler, shared types
  Meepliton.Engine/         Data-driven game engine, rules language, 20 example games
  Meepliton.Tests/          xUnit tests
  games/
    Meepliton.Games.Skyline/ First game module
    Meepliton.Games.Custom/  Hosts any game built in the Workshop

apps/frontend/              React 18 + TypeScript + Vite
  src/platform/             Auth, lobby, room chrome
  src/platform/designer/    Game designer, including the Workshop (workshop/)
  src/games/
    registry.ts             ← only file edited when adding a game
    skyline/                Skyline game UI
    custom/                 Generic table that draws any Workshop game

packages/
  contracts/                @meepliton/contracts (TypeScript types)
  ui/                       @meepliton/ui (platform chrome components)

scripts/
  new-game.ps1              Game scaffolder

tools/
  gamecheck/                Plays random games of a definition and reports dead ends
  art/                      Generators for the example games' pictures
  upgrade-db/               Rewrites stored game definitions to the current format (dry run unless --write)

docs/
  requirements.md           Full architecture and requirements
  designer-guide.md         Guide for building games in the Workshop
  specs/engine-core-format.md   Engine contract

.claude/
  settings.json             Shared contributor permissions + hooks
  skills/                   Skill files — attach to Claude conversations
  commands/                 Slash commands (/scaffold-game)
```

## Architecture

See [docs/requirements.md](docs/requirements.md) for full architecture, ADRs, and roadmap.
