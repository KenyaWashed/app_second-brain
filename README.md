# Kenyawashed second brain

A desktop note-taking app shaped like a brain map. Type a task, an idea or paste a link, and an AI files it under the right branch and shows it on a 3D map.

![Map page: branches on the 3D map, the notes sidebar on the right, the capture box at the bottom](docs/images/ban-do.png)

Screenshots use the sample data that ships with the app. The interface is in Vietnamese.

## What it is for

- Keep tasks, ideas, links and reading in one place, grouped by branch (Job, Learn, Research, Personal and so on).
- See the whole brain on one map: which branches are active and how much of each is done.
- Capture quickly and let the AI pick the place and suggest a deadline. With no AI connected, the app files notes by keyword.
- Track work by deadline, and read new papers every day with a short summary.

## Pages

| Page | What it does |
|---|---|
| Bản đồ (Map) | 3D map of the branches. Capture box at the bottom, notes sidebar on the right, a counter of AI tokens used. |
| Cây (Tree) | Every branch, group and task as a tree. |
| Dự án (Projects) | Task board for each branch. |
| Tiến độ (Progress) | Month calendar and tasks sorted by deadline. |
| News | New papers every day with short summaries, plus saved reading. |
| Sửa (Edit) | Add, edit and delete branches, groups and tasks. |
| AI | Connect an AI, set the order they are asked in, turn on sync. |

Press `/` to search. Press `Esc` on any other page to go back to the map. The sun button switches between dark and light.

![Progress page: month calendar and the list of tasks by deadline](docs/images/tien-do.png)

## How to run

### Windows, the quick way

1. Put the source in `D:\kenyawashed\app_secondbrain`.
2. Double-click `setup.bat`. The script checks the machine, prints a plan, waits for you to type `Y`, then installs what is missing (Rust, Node.js, Visual C++ Build Tools, WebView2) and builds the app.
3. Open `kenyawashed.exe` in the same folder. Your data lives in `data`, next to it.

If you built the app with an older `setup.bat`, your notes are in `KenyaWashed\data`. Close the app and copy that folder to `data` before opening the new `kenyawashed.exe`. If you already have a `data` folder, do not overwrite it: the two folders hold separate notes.

The first build takes about 10 to 20 minutes. To see what the machine is missing without installing anything: `setup.bat -CheckOnly`.

### While developing

You need Node.js and Rust installed.

```
npm ci
npm run tauri dev
```

To view only the interface in a browser: `npm run dev`. That version keeps data in the browser and has no AI calls, link reading or sync, because those need the Rust core.

### Build and checks

```
npm run tauri build
npx tsc --noEmit
npm test
cargo test --manifest-path src-tauri/Cargo.toml
```

On Linux, install `libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev` first.

## Connecting an AI

Open the **AI** page and pick one:

- **ChatGPT**: sign in through the browser and use your ChatGPT Plus or Pro plan.
- **Claude**: through Claude Code, installed and signed in on the machine.
- **Gemini**: through Antigravity CLI, installed and signed in on the machine.
- **OpenRouter**: sign in through the browser and pay per use.
- **Advanced**: paste a Claude API key, or add any model with an OpenAI-style API (DeepSeek, Groq, Ollama and others).

The first AI in the ask order answers first. If it fails, the app tries the next one.

## Sync between machines

Optional, and it uses your own Supabase project.

1. Create a project on supabase.com, open the SQL Editor and run `supabase/schema.sql`.
2. In the app, on the AI page under sync: enter the Project URL and the anon key, then create an account and sign in.

The app syncs when it opens, every 5 minutes, and 20 seconds after each edit.

## Folder structure

```
src/                      interface: React, TypeScript, three.js
  App.tsx                 puts the pages together, page switching, automatic sync
  core/                   shared parts: data store, calls into Rust, top bar, colours, icons
  modules/                one folder per page
    map/                  Map page, capture box, notes sidebar
    tree/                 Tree page
    projects/             Projects page
    progress/             Progress page
    news/                 News page
    editor/               Edit page
    settings/             AI page
    reader/               reading pane and contents pane
    welcome/              first-run intro page
src-tauri/src/            Rust core
  platform/               SQLite, settings and keys, paths
  modules/                ai, items, links, papers, settings, sync
tests/                    interface tests and module-boundary rules
supabase/schema.sql       sync tables and access rules
docs/images/              the pictures in this file
_ai/                      rules and notes for the AIs that write this code together (Vietnamese)
setup.bat, setup.ps1      install tools and build on Windows
edition.json              personal build or release build
```

More detail on each part: [_ai/ARCHITECTURE.md](_ai/ARCHITECTURE.md) (Vietnamese).

## Data and keys

- Your data stays on your machine, in SQLite inside the `data` folder. Set the `KENYA_DATA_DIR` environment variable to store it somewhere else.
- API keys and sign-in tokens are stored as plain text in `data\brain.sqlite`. They are never synced, but do not send the `data` folder to anyone.
- `.gitignore` already blocks `data/`, `KenyaWashed/`, and `.exe`, `.sqlite` and `.env` files.

## Writing code with several AIs

Claude reads `CLAUDE.md`, Gemini reads `GEMINI.md`, ChatGPT (Codex) reads `AGENTS.md`. All three follow `_ai/RULES.md`.

## License

Copyright (C) 2026 KenyaWashed

This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License, version 3, as published by the Free Software Foundation.

In short: you may use, study, change and share this code, but anything you distribute, or run as a service for other people over a network, must also be released in full under the same license, with its source code. This program comes with no warranty.

The full text is in [LICENSE](LICENSE).
