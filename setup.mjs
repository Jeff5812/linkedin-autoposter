#!/usr/bin/env node
// Guided one-time setup (npm run setup). Opens each page that needs YOUR sign-in or
// approval, tells you what to click, and saves the keys you paste straight into the
// .env files. Secrets are typed hidden and never leave this PC. Safe to re-run: it
// skips anything already configured.

import { execFile, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const POSTIZ_DIR = path.resolve(HERE, "..", "postiz-app");
const ENV = path.join(HERE, ".env");
const POSTIZ_ENV = path.join(POSTIZ_DIR, ".env");
const PREFS = path.join(HERE, "preferences.json");
const TOKEN = path.join(HERE, "linkedin-token.json");
const LOGO = path.join(HERE, "assets", "app-logo.png");
const POSTIZ = "http://localhost:4007";
const REDIRECT_POSTIZ = `${POSTIZ}/integrations/social/linkedin`;
const REDIRECT_DIRECT = "http://localhost:3939/linkedin/callback";

// ------------------------------------------------------------------ helpers

const c = (code) => (s) => (process.stdout.isTTY ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = c("1"), dim = c("2"), green = c("32"), yellow = c("33"), cyan = c("36");

const say = (...lines) => console.log(lines.join("\n"));
const step = (n, title) =>
  say("", bold(cyan(`── ${typeof n === "number" ? `Step ${n}: ` : ""}${title} ${"─".repeat(Math.max(0, 50 - title.length))}`)));
const done = (msg) => {
  say(green(`✔ ${msg}`));
  fs.appendFileSync(path.join(HERE, "setup.log"), `[${new Date().toISOString()}] ${msg}\n`);
};

function open(url) {
  say(dim(`  (opening ${url})`));
  execFile("rundll32", ["url.dll,FileProtocolHandler", url], () => {});
}

function askLine(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

// Hidden input: echoes * per character, supports paste and backspace.
function askHidden(prompt) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(prompt);
    let value = "";
    const finish = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write("\n");
      resolve(value.trim());
    };
    const onData = (buf) => {
      for (const ch of buf.toString("utf8")) {
        if (ch === "\r" || ch === "\n") return finish();
        if (ch === "\u0003") {
          process.stdout.write("\n");
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
        } else if (ch >= " ") {
          value += ch;
          process.stdout.write("*");
        }
      }
    };
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}

const pause = (msg = "Press Enter when done... ") => askLine(yellow(`  ${msg}`));

async function yes(question, def) {
  const a = (await askLine(`${question} ${def ? "[Y/n]" : "[y/N]"} `)).toLowerCase();
  return a ? a.startsWith("y") : def;
}

async function askRequired(prompt, { hidden = false, check } = {}) {
  for (;;) {
    const v = hidden ? await askHidden(prompt) : await askLine(prompt);
    const problem = !v ? "It can't be empty." : check?.(v);
    if (!problem) return v;
    say(yellow(`  ${problem} Try again.`));
  }
}

function readEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

function setEnv(file, key, value) {
  // Single quotes are literal for both Node's .env parser and Docker Compose ($ not expanded).
  if (/['\r\n]/.test(value)) throw new Error(`${key} contains a quote or line break; check what you pasted`);
  const safe = /^[\w.\-~+/=:@]*$/.test(value) ? value : `'${value}'`;
  const lines = fs.existsSync(file) ? fs.readFileSync(file, "utf8").split(/\r?\n/) : [];
  const i = lines.findIndex((l) => new RegExp(`^\\s*${key}\\s*=`).test(l));
  if (i >= 0) lines[i] = `${key}=${safe}`;
  else lines.splice(lines.at(-1) === "" ? lines.length - 1 : lines.length, 0, `${key}=${safe}`);
  fs.writeFileSync(file, lines.join("\n").replace(/\n*$/, "\n"));
}

function run(cmd, args, cwd = HERE) {
  return spawnSync(cmd, args, { cwd, stdio: "inherit", shell: false }).status === 0;
}

const node = (...args) => run(process.execPath, [path.join(HERE, "autoposter.mjs"), ...args]);

async function waitForUrl(url, seconds) {
  for (let i = 0; i < seconds / 3; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000), redirect: "manual" });
      if (res.status < 500) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  return false;
}

function setPublisher(publisher) {
  const prefs = JSON.parse(fs.readFileSync(PREFS, "utf8"));
  prefs.publisher = publisher;
  fs.writeFileSync(PREFS, JSON.stringify(prefs, null, 2) + "\n");
}

function linkedinTokenDaysLeft() {
  try {
    const t = JSON.parse(fs.readFileSync(TOKEN, "utf8"));
    return Math.floor((t.expiresAt - Date.now()) / 86_400_000);
  } catch {
    return -1;
  }
}

// ------------------------------------------------------------------- steps

async function linkedinApp() {
  step(1, "LinkedIn Page");
  say(
    "Every LinkedIn developer app must belong to a LinkedIn Company Page that you admin.",
    "A simple page is fine (e.g. your name + \"Dev\", or your studio name)."
  );
  if (!(await yes("Do you already admin a LinkedIn Company Page?", false))) {
    open("https://www.linkedin.com/company/setup/new/");
    say("  Create the page (name, URL, industry, logo optional) and accept LinkedIn's terms.");
    await pause();
  }
  done("LinkedIn Page ready");

  step(2, "Create the LinkedIn developer app");
  open("https://www.linkedin.com/developers/apps/new");
  say(
    "  Fill in:",
    `    App name:      ${bold("Autoposter")}  (any name; only you see it)`,
    "    LinkedIn Page: the page from step 1",
    `    App logo:      upload ${bold(LOGO)}`,
    "    Tick the legal agreement (that's you agreeing, not me), then Create app."
  );
  execFile("explorer.exe", [`/select,${LOGO}`], () => {});
  await pause("Press Enter once the app is created... ");

  say(
    "",
    `  ${bold("Settings tab")} → ${bold("Verify")} next to the Page → open the link → Verify.`,
    "  (You're the Page admin, so you approve your own app.)"
  );
  await pause();

  say(
    "",
    `  ${bold("Products tab")} → click Request access on:`,
    `    • ${bold("Share on LinkedIn")}                          (instant)`,
    `    • ${bold("Sign In with LinkedIn using OpenID Connect")} (instant)`,
    `    • ${bold("Advertising API")} (optional, only needed for the Postiz route).`,
    "      Use case to write: Publishing and scheduling posts to my own LinkedIn",
    "      profile and Page with a self-hosted scheduling tool (Postiz).",
    "      This one is reviewed by LinkedIn and can take days."
  );
  await pause();

  say(
    "",
    `  ${bold("Auth tab")} → Authorized redirect URLs for your app → add BOTH:`,
    `    ${bold(REDIRECT_DIRECT)}`,
    `    ${bold(REDIRECT_POSTIZ)}`,
    "  Then copy the Client ID and the Primary Client Secret from the same tab."
  );
  const id = await askRequired("  Paste the Client ID: ", {
    check: (v) => (/^\w{8,}$/.test(v) ? null : "That doesn't look like a Client ID."),
  });
  const secret = await askRequired("  Paste the Primary Client Secret (hidden): ", { hidden: true });
  for (const file of [ENV, POSTIZ_ENV]) {
    setEnv(file, "LINKEDIN_CLIENT_ID", id);
    setEnv(file, "LINKEDIN_CLIENT_SECRET", secret);
  }
  done("LinkedIn app keys saved to linkedin-autoposter\\.env and postiz-app\\.env");
}

async function directRoute() {
  step(3, "Connect your LinkedIn profile");
  setPublisher("linkedin");
  done('Publisher set to "linkedin" (posts go straight to your profile, no Postiz needed)');
  const days = linkedinTokenDaysLeft();
  if (days > 7 && !(await yes(`Already connected (${days} days left). Reconnect anyway?`, false))) return;
  for (;;) {
    say("  Your browser will open LinkedIn: sign in if asked, then click Allow.");
    if (node("--linkedin-login")) {
      done("LinkedIn profile connected");
      return;
    }
    say(
      yellow("  Login didn't complete. Usual causes: redirect URL not added on the Auth tab,"),
      yellow("  or 'Share on LinkedIn' / 'Sign In with LinkedIn' products not added yet.")
    );
    if (!(await yes("Try again?", true))) return;
  }
}

async function postizRoute() {
  step(3, "Postiz");
  setPublisher("postiz");
  done('Publisher set to "postiz"');

  say("  Restarting Postiz so it picks up your LinkedIn app keys...");
  run("docker", ["compose", "up", "-d"], POSTIZ_DIR);
  if (!(await waitForUrl(POSTIZ, 180))) {
    say(yellow("  Postiz isn't answering on http://localhost:4007. Is Docker Desktop running? Re-run setup after starting it."));
    return false;
  }

  const postizEnv = readEnv(POSTIZ_ENV);
  if (postizEnv.DISABLE_REGISTRATION !== "true") {
    open(`${POSTIZ}/auth`);
    say("  Create your Postiz account (your email + a password you choose).");
    await pause("Press Enter once you're signed in to Postiz... ");
    setEnv(POSTIZ_ENV, "DISABLE_REGISTRATION", "true");
    run("docker", ["compose", "up", "-d"], POSTIZ_DIR);
    await waitForUrl(POSTIZ, 180);
    done("Postiz account created; new sign-ups are now disabled");
  }

  open(`${POSTIZ}/launches`);
  say("  Click Add Channel → LinkedIn → sign in to LinkedIn → Allow.");
  say(dim("  (If it says NotEnoughScopes, the Advertising API isn't approved yet: re-run setup and pick N.)"));
  await pause();

  if (!readEnv(ENV).POSTIZ_API_KEY) {
    open(`${POSTIZ}/settings`);
    say("  Settings → Agents / Dev tab → copy the API key.");
    const key = await askRequired("  Paste the Postiz API key (hidden): ", { hidden: true });
    setEnv(ENV, "POSTIZ_API_KEY", key);
    done("Postiz API key saved");
  }

  // Postiz has to be up at posting time, so start Docker Desktop with Windows.
  const exe = path.join(process.env.LOCALAPPDATA || "", "Programs", "DockerDesktop", "Docker Desktop.exe");
  if (fs.existsSync(exe) && (await yes("Start Docker Desktop automatically when you sign in to Windows?", true))) {
    run("reg", ["add", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run", "/v", "Docker Desktop", "/t", "REG_SZ", "/d", `"${exe}"`, "/f"]);
    done("Docker Desktop set to start at sign-in");
  }
  return true;
}

async function claudeKey() {
  step(null, "Who writes the posts");
  if (readEnv(ENV).ANTHROPIC_API_KEY) {
    if (!(await yes("A Claude API key is saved and will be used. Replace it?", false))) return;
  } else {
    say(
      "  By default posts are written through your Claude Code login (your Claude plan),",
      "  so no API key or credit is needed. An API key is only useful if Claude Code isn't",
      "  installed or signed in on this PC."
    );
    if (!(await yes("Use a Claude API key instead?", false))) {
      done("Posts will be written with your Claude Code login");
      return;
    }
  }
  open("https://platform.claude.com/settings/keys");
  say(
    "  Sign in → Create Key → name it \"autoposter\" → copy it.",
    "  The account needs a little credit (Billing); this uses about 4 requests a week."
  );
  const key = await askRequired("  Paste the Claude API key (hidden): ", {
    hidden: true,
    check: (v) => (v.startsWith("sk-ant-") ? null : "Claude API keys start with sk-ant-."),
  });
  setEnv(ENV, "ANTHROPIC_API_KEY", key);
  done("Claude API key saved");
}

async function finish() {
  step(null, "Schedule and check");
  run("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(HERE, "install-task.ps1")]);
  done("Scheduled tasks installed");
  say("");
  node("--check");
  say("");
  if (await yes("Write a preview of this week's posts now? (nothing is posted; costs a few cents)", true)) {
    node("--dry-run");
  }
}

// -------------------------------------------------------------------- main

async function main() {
  say(
    bold("\nLinkedIn autoposter setup"),
    "Pages open in your browser one at a time. Do what it says there, then come back",
    "to this window. Keys you paste are hidden and saved only on this PC. About 10 minutes.\n"
  );
  if (!process.stdin.isTTY) {
    say("Run this in a terminal window: npm run setup");
    process.exit(1);
  }

  say(
    bold("How should posts reach LinkedIn?"),
    `  1 = One-click ${green("(recommended)")}: at post time a window pops up; you click Post.`,
    "      No LinkedIn developer app, Company Page or Docker needed.",
    "  2 = Fully automatic via LinkedIn's API: needs a developer app linked to a Company Page.",
    "  3 = Postiz: needs the developer app AND LinkedIn's Advertising API approval."
  );
  let route = "";
  while (!["1", "2", "3"].includes(route)) route = (await askLine("Choose 1, 2 or 3 [1]: ")) || "1";

  if (route === "1") {
    step(1, "One-click posting");
    setPublisher("manual");
    done('Publisher set to "manual" (one-click posting)');
  } else {
    const env = readEnv(ENV);
    if (env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET) {
      say(green("✔ LinkedIn app keys already saved"), dim("  (to redo them, clear LINKEDIN_CLIENT_ID in .env)"));
    } else {
      await linkedinApp();
    }
    if (route === "3") {
      if (!(await postizRoute())) return;
    } else {
      await directRoute();
    }
  }
  if (route !== "3") {
    say(dim("  Postiz isn't needed on this route. To free ~3 GB RAM: docker compose stop (in postiz-app)."));
  }

  await claudeKey();
  await finish();

  const drafts = path.join(HERE, "drafts");
  say(
    "",
    bold(green("Setup complete.")),
    {
      1: `Every Sunday 18:00 the week's posts are written to ${drafts} (edit them if you like).\nAt each post time a window pops up: click "Copy & open LinkedIn", then Post.`,
      2: `Every Sunday 18:00 the week's posts are written to ${drafts}.\nOpen one, edit it, set status: approved, and it posts at its time.`,
      3: "Every Sunday 18:00 three drafts appear in Postiz (http://localhost:4007). Review and schedule them there.",
    }[route],
    "Add notes to build-log.md during the week; they make Monday's post."
  );
}

main().catch((err) => {
  say(yellow(`\nSetup stopped: ${err.message}`));
  process.exitCode = 1;
});
