# linkedin-autoposter

Writes one LinkedIn post a day in your voice, puts it in front of you at posting
time, and drafts replies to comments. Nothing is posted without you.

## How it works

Every evening at 18:00 a scheduled task writes any missing posts for the next three
days into `drafts/`. Each day has a post type:

| Day | Post | Source |
| --- | --- | --- |
| Mon, Sat | Showcase | one of your projects from `showcase.projects`, rotating, written from its README |
| Tue, Thu, Sun | Tip | the next topic from `tip.topics`, rotating |
| Wed | Build in public | notes in `build-log.md` and your recent public GitHub commits |
| Fri | News take | the most relevant recent article from your RSS feeds |

Posts only use facts from their sources. If there is nothing new for a build or news
post, that day gets a tip instead.

Showcase posts follow a set layout: what you built and for whom, 🔹 what it does,
✅ why it matters to the business, and the project link. If you have a screen
recording of the project working, attach it when you post.

At 09:00 a window shows the day's post. **Copy & open LinkedIn** copies it (including
any edits made in the window) and opens LinkedIn's post box; you click Post. The other
buttons are **Remind me in 1 hour** and **Skip**. If the PC is off at posting time,
the window appears when you are back, up to 12 hours late.

## Requirements

- Windows (scheduled tasks and the post and reply windows)
- Node.js 20.12 or later
- ChatGPT's Codex CLI, signed in (it comes with OpenAI's VS Code extension). Posts are
  written with `codex exec` on your ChatGPT plan. Claude Code or an Anthropic API key
  work instead (see [Writing engine](#writing-engine)).

## Setup

```
npm install
npm run setup
```

The setup asks how posts should reach LinkedIn (one-click is the default and needs no
LinkedIn developer app), collects any keys that route needs, installs the scheduled
tasks and the reply hotkey, and runs a check.

## Daily use

- Add a line to `build-log.md` when you ship, fix or learn something. Build posts are
  only as good as these notes.
- Drafts appear in `drafts/` one to three days ahead. Edit the text freely, or set
  `status: skip` to drop a day.
- `npm run post-next` shows the next waiting post immediately.

Draft statuses: `pending` (waiting), `opened` (copied to LinkedIn), `skip`,
`missed` (over 12 hours late; set `status: pending` and run `npm run post-next` to
use it anyway).

## Reply helper

1. On LinkedIn, select a comment and press Ctrl+C.
2. Press Ctrl+Alt+R. A window shows three replies: short, one that adds a point, and
   one that asks a question back. They use your voice settings and your last three posts.
3. Edit one if needed, click Copy, then paste it as your reply on LinkedIn.

Your LinkedIn account is never automated. The log records only which option was
copied, never the comment or reply.

## Configuration

Everything lives in `preferences.json`:

| Key | What it controls |
| --- | --- |
| `author`, `voice` | who you are, tone, length, format rules and phrases to avoid |
| `schedule` | timezone, posting time, and the post type for each day |
| `showcase` | the projects that get showcase posts, with their links and README addresses |
| `build` | GitHub user and short descriptions of your projects |
| `tip.topics` | tip rotation |
| `news` | RSS feeds, interests, maximum article age |
| `publisher` | `manual` (one-click), `linkedin` or `postiz` |
| `ai` | `engine`, `chatgptModel`, `model`, `effort` for posts, `replyEffort` for replies |

Changing `publisher` or the evening time: re-run
`powershell -ExecutionPolicy Bypass -File install-task.ps1 [-Time 18:00] [-AheadDays 3]`.

## Writing engine

With `ai.engine` set to `chatgpt` (the default here), posts and replies are written by
ChatGPT through the Codex CLI that ships with OpenAI's VS Code extension, using the model
in `ai.chatgptModel` (`gpt-6-luna`). Usage counts toward your ChatGPT plan. If a run
fails with a sign-in error, run `codex login` once. Set `CODEX_BIN` if the CLI lives
somewhere else.

Other engines: `claude-code` writes through Claude Code on your Claude plan, `api`
through the Anthropic API with `ANTHROPIC_API_KEY`, and `auto` picks between those two.
They use `ai.model` at `ai.effort`.

## Other ways to publish

### Directly through the LinkedIn API (`publisher: linkedin`)

Posts go out on their own once you set `status: approved` on a draft. This needs a
LinkedIn developer app, and every app must belong to a LinkedIn Company Page.

1. Create the app at <https://www.linkedin.com/developers/apps> and add the self-serve
   products **Share on LinkedIn** and **Sign In with LinkedIn using OpenID Connect**.
2. On the Auth tab, add the redirect URL `http://localhost:3939/linkedin/callback`.
3. Run `npm run setup`, choose option 2, and sign in when the browser opens.

Extra statuses: `approved`, `posted` (with the post URL), `failed` (reason in `error:`)
and `posting` (a run was interrupted; check LinkedIn). LinkedIn's login lasts 60 days;
runs warn before it expires, then run `npm run linkedin-login`.

### Through a self-hosted Postiz (`publisher: postiz`)

Drafts go to a Postiz calendar, expected in `../postiz-app` and started with
`docker compose up -d`. Postiz's LinkedIn integration needs the **Advertising API**
product on top of the two above (approved by LinkedIn; the Development tier is enough)
and the redirect URL `http://localhost:4007/integrations/social/linkedin`. Then run
`npm run setup` and choose option 3. Without Advertising API access, Postiz refuses the
connection with `NotEnoughScopes`.

LinkedIn references: [permissions](https://learn.microsoft.com/linkedin/marketing/increasing-access),
[access tiers](https://learn.microsoft.com/linkedin/marketing/integrations/marketing-tiers),
[restricted uses](https://learn.microsoft.com/linkedin/marketing/restricted-use-cases),
[refresh tokens](https://learn.microsoft.com/linkedin/shared/authentication/programmatic-refresh-tokens),
[Share on LinkedIn](https://learn.microsoft.com/linkedin/consumer/integrations/self-serve/share-on-linkedin).

## Commands

| Command | Does |
| --- | --- |
| `npm run setup` | guided setup |
| `npm run check` | checks keys, sources and upcoming days; writes nothing |
| `npm run preview` | writes the coming posts and prints them; saves nothing |
| `npm run run-week` | writes any missing posts for the next 7 days |
| `npm run post-next` | shows the next waiting post now |
| `npm run reply` | reply helper for the comment on the clipboard |
| `npm run publish` | what the 15-minute task runs |
| `npm run linkedin-login` | signs in to LinkedIn (`linkedin` publisher only) |

`autoposter.mjs` also takes `--days=N`, `--only=build|tip|news|showcase`, `--force` and
`--publisher=manual|linkedin|postiz`.

## Files

| Path | |
| --- | --- |
| `autoposter.mjs` | writing, scheduling, publishing and the reply helper |
| `post-dialog.ps1`, `reply-dialog.ps1` | the post and reply windows |
| `setup.mjs`, `install-task.ps1` | setup, scheduled tasks and the Ctrl+Alt+R shortcut |
| `preferences.json`, `build-log.md` | your settings and notes |
| `assets/app-logo.png` | logo for a LinkedIn developer app |
| `drafts/`, `state.json`, `.env`, `linkedin-token.json`, `*.log` | local only, not committed |

Remove the scheduled tasks with
`Unregister-ScheduledTask -TaskName "LinkedIn Autoposter*" -Confirm:$false`
and the hotkey by deleting the Start Menu shortcut "LinkedIn Reply Helper".
