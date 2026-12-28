[简体中文](README.md) · **English**　｜　[Model and token usage](#model-and-token-usage) · [Install](#install) · [Try steering](#try-steering) · [Update frequency](#update-frequency) · [How it works](#how-it-works) · [FAQ](#faq)

<p align="center">
  <img src="assets/deskmate-en.png" width="650" alt="Deskmate for DeepSeek Harness · See where the work is headed.">
</p>

# Work with DSH as if you were sitting side by side

You give DeepSeek Harness (DSH) a task and switch to something else. A few minutes later, you check back. It’s read a dozen files, and you still want to ask, **“How’s it going? What have you found?”**

**Deskmate** is a DSH plugin inspired by the way **Codex** shares progress as it works. It prompts DSH to drop a sentence or two into the same chat about what it’s learned, where it’s stuck, or what it plans to do next.

If it’s on track, a glance is enough. If it’s headed the wrong way or you remember something you left out, you can jump in just as you would with a teammate at the next desk.

> **DSH**　The last few reports all mention this issue. I’ll look further back to see when it first showed up.
>
> **You**　Oh, I forgot to mention we shipped a fix last Friday. I want to know if anyone’s seen it since.
>
> **DSH**　Got it. I’ll stick to reports that came in after Friday’s fix.

Want to follow every step or just check in occasionally? [Choose how often you hear from DSH](#update-frequency). For a quiet run, just ask for the final result.

## Model and token usage

**Which model writes the updates?** The one you selected for the current DSH chat. We used DeepSeek V4.1 Flash for the inventory example below. Deskmate needs no extra API key and makes no separate model requests for updates.

**Does it use extra tokens?** Yes. The guidance added to the system prompt and any reminders count as **input tokens**. The updates the model writes count as **output tokens**. If later requests include that text, it counts toward their input too. On a metered plan, the extra cost depends on your model, the length of the task and how often you get updates.

To reduce token usage, try **Long** mode or a longer custom interval. The system prompt guidance still uses input tokens even when the model stays quiet.

## Install

In the DSH sidebar, open **Plugins → Installed → Add plugin**, enter the package name below and click **Install**. Leave out `npm install`.

```text
dsh-deskmate
```

Enable **Deskmate** under **Installed**. New installations start in **Standard** mode. To update and keep your reminder interval, enter `dsh-deskmate@0.3.2` in the same field. If the mirror does not list the new version yet, switch to the **official npm registry** and try again.

**Compatibility**　Deskmate 0.3.2 supports DSH 0.3.x (starting with 0.3.0-rc.4) and 0.4.x (including 0.4.0-rc.1). Tested with DSH 0.4.0-rc.1 on macOS. If the old options still appear, let the current task finish, then quit and reopen DSH.

<details>
<summary>Install from GitHub, a local file or the CLI</summary>

Paste this URL into **Add plugin** or [download the same package](https://github.com/MJorgin/dsh-deskmate/releases/download/v0.3.2/dsh-deskmate-0.3.2.tgz) and enter its absolute path.

```text
https://github.com/MJorgin/dsh-deskmate/releases/download/v0.3.2/dsh-deskmate-0.3.2.tgz
```

To install in the desktop profile using the DSH CLI, run the following command.

```sh
dsh plugin --profile desktop add dsh-deskmate@0.3.2
```

</details>

## Try steering

Open a new chat in a project with a README, source files and tests. Send this request.

```text
Read the README, source files and tests. Find the step most likely to trip up a first-time user. Keep this read-only. Don’t edit any files.
```

While DSH is still working, use **Steer message** to send a follow-up.

> For now, just check the installation steps in the README. Skip the source files and tests.

If the composer shows **Queue message**, press <kbd>⌘</kbd> + <kbd>Enter</kbd> on macOS or <kbd>Ctrl</kbd> + <kbd>Enter</kbd> on Windows and Linux. If it already shows **Steer message**, press <kbd>Enter</kbd>.

Watch which files DSH reads next. It should focus on the installation steps. **A tool that’s already running may finish.** Use DSH’s Stop button if you need to interrupt it immediately. Deskmate won’t automatically pause for approval before an edit.

### Did DSH actually change course?

In a test with fictional inventory records, we asked DSH to check several stores. It had just finished East and was about to start West when we told it to focus on North. **All six subsequent file reads were for North.**

The screenshot below shows a separate run with seven documents from the North store. In the second update, DSH says a transfer was canceled and it needs to check a revised receipt. If you have a newer copy, that’s your cue to share it. The final count was 50 units. The report listed 47, an undercount of three.

<img src="assets/progress.png" width="725" alt="DSH chat in Chinese. Two updates describe the outstanding inventory checks and a revised receipt. The final reply reconciles 50 units against 47 reported.">

## Update frequency

Open **Plugins → Installed → Deskmate**. Pick an **Update interval** on the plugin page and click **Save**. The new setting takes effect at the next check. Start with Standard if you’re unsure.

The panel follows DSH’s interface language. Switch between English and Chinese in **Settings → General → Language**. Your interval stays the same. In chat, Deskmate asks the model to use the language of your request.

Still on v0.3.0? Scroll down to **Components** and click **Deskmate ›** to open the original settings page.

| How you want to work | Setting | When Deskmate prompts the model |
| --- | --- | --- |
| Follow each step while debugging | Short | After each batch of tool calls |
| Check in while doing other work | **Standard (default)** | After 3 batches without an update or about 1 minute of silence |
| Leave it running and hear the highlights | Long | After 8 batches without an update or about 3 minutes of silence |
| Get occasional updates during a long file review | Custom | After your chosen quiet period, regardless of batch count |

For a reminder after **45 seconds** of silence, choose **Custom**, enter `45`, select **seconds** and click **Save**. Use whole numbers from 1 to 86,400 for seconds or 1 to 1,440 for minutes. Switching to a preset keeps your last saved custom interval.

<img src="assets/interval-en.png" width="600" alt="Preview of Deskmate’s English settings panel with Custom selected and the interval set to 45 seconds.">

**The interval controls reminders.** The model may volunteer an update early or skip a reminder.

## How it works

When enabled, Deskmate uses DSH’s `systemPrompt.section()` to add [guidance](prompts.js) to the main chat’s existing system prompt. It asks the model to briefly flag confirmed findings, blockers and decisions that need your input.

Deskmate tracks the time since the last update or reminder, batches of tool calls and tool errors locally. **It checks whether a reminder is due only when DSH is ready for the next step.** Suppose you set a custom interval of 45 seconds.

1. DSH says, “I’ll check the original records,” then runs a command that takes two minutes.
2. At 45 seconds, the command is still running. Deskmate leaves it alone and sends no request.
3. Two minutes in, DSH is ready to continue. Deskmate adds a reminder to the next request asking the model to share what it found. After reviewing the results, the model might say, “One return is missing from the total. I’ll double-check the date.”

If you steer the task, DSH delivers your message at the next step. Deskmate prompts the model to address it first, even if 45 seconds haven’t passed. [See what triggers a reminder](index.js)

<details>
<summary>When does the clock reset? What if a tool fails?</summary>

- The clock starts with the turn and resets after each update or reminder. Parallel tool calls count as one batch.
- In Short and Standard modes, a silent first batch triggers a reminder at the next step. In Standard and Long modes, repeated unanswered reminders gradually increase the number of batches between prompts.
- In every mode, steering messages and new tool errors take priority. The model may also speak up early if a decision could be costly to undo.
- In the inventory screenshot, we used DeepSeek V4.1 Flash with an 8-second custom interval. The next step triggered a reminder at 9.6 seconds. The first update appeared about 13 seconds into the run.

</details>

## FAQ

### DSH already supports steering. What does Deskmate add?

DSH delivers your message at the next step. Deskmate prompts the model to share enough progress for you to spot **when to jump in**. “Read 12 files” tells you little about how DSH understood the task. “I’ll look further back” is your cue to mention Friday’s fix.

### Does it show the model’s private reasoning?

No. The model writes short, visible updates about confirmed findings, obstacles and choices that need your input. Deskmate never reads or displays private reasoning.

### Where can I see what Deskmate sent to the model?

Open the turn’s context view below the reply. If Deskmate added a reminder to a request during that turn, look for `deskmate` in the injected content to read it.

### Does the plugin store my conversations?

DSH stores your interval settings. Deskmate tracks only the current turn in the main session, including step counts, timing, whether the model spoke and whether a tool failed. It keeps no copies of chats, tool arguments or results. It makes no network calls of its own and adds no tool permissions. Your chosen model receives the prompts with the regular request, and DSH may include them in session history.

<details>
<summary>For developers · Tests and packaging</summary>

Use Node.js 22.19 or later. Unit tests use only built-in Node modules. Integration tests run your local DSH installation with a temporary profile and a mock model. They cover installation, read-only tools, failures, steering and all four modes without incurring model charges.

```sh
npm test
npm run test:dsh
npm pack --ignore-scripts
```

The integration tests look for the CLI bundled with the macOS app by default. Set `DSH_CLI` to specify a different path.

</details>
