[简体中文](README.md) · **English**　｜　[Install](#install) · [Try steering](#try-steering) · [Update frequency](#update-frequency) · [FAQ](#faq)

<p align="center">
  <img src="assets/deskmate-en.png" width="650" alt="Deskmate for DeepSeek Harness · See where the work is headed.">
</p>

# You asked for one brighter button. Why did every page change?

You ask DeepSeek Harness (DSH) to brighten the **Pay** button at checkout. It reads a few files. Everything looks fine until you open the preview and see that the buttons on the sign-in and cart pages changed too.

**Deskmate** is a DSH plugin that prompts the model to share a quick update in the same chat, the way a teammate sitting next to you might. When you hear what it plans to change, you have a chance to step in.

**Here’s how that conversation might go.**

> **You**　Make the Pay button a bit brighter at checkout.
>
> **DSH**　It shares a style with the sign-in button. I’m going to brighten the default color for primary buttons.
>
> **You, mid-task**　Hold on. Checkout only. Leave the other pages alone.
>
> **DSH**　Got it. I’ll set the color just for the Pay button on the checkout page.

## When it helps

Deskmate is most useful when a task takes several steps and you know something the model doesn’t.

| You ask DSH to… | You hear… | You can jump in with… |
| --- | --- | --- |
| Calculate last week’s sales | “I found all the orders created last week.” | “Use the payment date and subtract refunds.” |
| Diagnose slow image uploads | “I’ll check how long the server takes to receive each image.” | “It freezes as soon as I pick a photo, before I hit Upload.” |
| Summarize customer feedback | “I’ve ranked the issues by ticket count.” | “One customer filed a dozen tickets. Count each customer once per issue.” |

For a quick question or a one-line translation, expect a direct answer. Want quiet for a longer task? Add “Just give me the final result” to your request.

## Install

In the DSH sidebar, open **Plugins → Add plugin**, paste this URL, then enable **Deskmate**. It starts in **Standard** mode and uses your current model. No extra API key is required.

```text
https://github.com/MJorgin/dsh-deskmate/releases/download/v0.3.1/dsh-deskmate-0.3.1.tgz
```

<details>
<summary>Local install, CLI and compatibility</summary>

You can also [download the package](https://github.com/MJorgin/dsh-deskmate/releases/download/v0.3.1/dsh-deskmate-0.3.1.tgz) and paste the file’s absolute path into **Add plugin**. To install from the CLI for the desktop profile, run the following command.

```sh
dsh plugin --profile desktop add https://github.com/MJorgin/dsh-deskmate/releases/download/v0.3.1/dsh-deskmate-0.3.1.tgz
```

Tested on macOS with DSH Desktop 0.3.0-rc.4. If you still see the old options after upgrading, let the current task finish, then quit and reopen DSH.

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

**The interval controls reminders. The model decides when to speak.** Deskmate checks the time between steps. If a command takes two minutes, a 45-second reminder has to wait until that command finishes.

<details>
<summary>When does the clock reset? What if a tool fails?</summary>

- The clock starts with the turn and resets after each update or reminder. Parallel tool calls count as one batch.
- In Short and Standard modes, a silent first batch triggers a reminder at the next step. In Standard and Long modes, repeated unanswered reminders gradually increase the number of batches between prompts.
- In every mode, steering messages and new tool errors take priority. The model may also speak up early if a decision could be costly to undo.
- In the inventory screenshot, we used DeepSeek V4.1 Flash with an 8-second custom interval. The next step triggered a reminder at 9.6 seconds. The first update appeared about 13 seconds into the run.

</details>

## FAQ

### DSH already supports steering. What does Deskmate add?

DSH delivers your message at the next step. Deskmate helps you spot **when to send it**. You might let “Reading a stylesheet” go by. Hearing “I’ll change the default button color across the site” gives you a reason to speak up.

### Does it show the model’s private reasoning?

No. The model writes short, visible updates about confirmed findings, obstacles and choices that need your input. Deskmate never reads or displays private reasoning.

### Why do I see injected context? Does it cost extra?

Deskmate includes guidance and reminders in the existing model request. To inspect a reminder, open the turn’s context view below the reply and look for `deskmate` in the injected content. The plugin makes no separate model requests. The prompts and visible updates use tokens, which may increase metered costs.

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
