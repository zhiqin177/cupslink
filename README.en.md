<h1 align="center">
  <img src="public/assets/talk-192.png" width="86" alt=""><br>
  cupslink · 传声筒
</h1>

<p align="center">
  <strong>A mailbox for long-distance couples.</strong><br>
  You choose which words to share. Your partner chooses when to receive them.
</p>

<p align="center">
  <a href="package.json"><img src="https://img.shields.io/github/package-json/v/zhiqin177/cupslink?label=version&amp;color=3C7496" alt="cupslink version"></a>
  <a href="#run-locally"><img src="https://img.shields.io/badge/Node.js-22.16%2B-39755D" alt="Node.js 22.16+"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-387B52" alt="MIT License"></a>
</p>

<p align="center">
  <a href="#run-locally"><strong>Run locally</strong></a> · <a href="#send-a-letter">Try both roles</a> · <a href="docs/guide.md">Guide (中文)</a><br>
  <sub><a href="README.md">简体中文</a> · <strong>English</strong></sub>
</p>

<p align="center">
  <a href="#send-a-letter"><img src="docs/images/cover.jpg" width="760" alt="The home screen shows two paper cups connected by a thread across a bay"></a>
</p>

---

## Send a letter

It’s **18:25**. You’ve rewritten a proposal three times today. You’d like to tell your partner how tired you are, but keep the thought of quitting to yourself. You write, “Can we talk when you’re free?” Your partner’s mailbox opens at **19:00**. That’s when the letter arrives.

[Start the local service](#run-locally), then choose **双人试玩** on the home screen. You can switch between two fictional accounts on one page. The interface is in Simplified Chinese.

| ① Choose a passage | ② Check the letter | ③ Open the inbox |
| :---: | :---: | :---: |
| ![Cup A’s private chat marks the passage about quitting as excluded](docs/images/compose.png) | ![Cup A reviews three lines of text with no excerpts attached](docs/images/confirm.png) | ![At 19:00, Cup B receives the three lines that Cup A approved](docs/images/inbox.png) |

1. **Write as Cup A (纸杯甲).** Choose **选句写信**, pick the passages you want to share and tap **生成草稿** to draft a letter. Excluded passages stay out of the picker. Choose **直接手写** to write from scratch.
2. **Check what will arrive.** Edit the draft and tap **核对预览** to review the recipient, text, attached excerpts and timing. Tap **确认发给纸杯乙** to confirm. The default delay is at least 10 minutes. You can cancel before delivery under **我的信箱 → 我发的**.
3. **Read as Cup B (纸杯乙).** Tap **快进** to advance the clock by **35 minutes**. Switch to Cup B, open **我的信箱** and choose **写回信**. Review and confirm the reply, then switch back to Cup A to see it. [View an example reply](docs/images/reply.png).

The trial clock moves only when you advance it. Switch to Cup B before you fast-forward and the inbox will still be empty.

## What you can decide together

| Action | What happens |
| --- | --- |
| Choose topics to share | Only topics both people allow are available. Quoting a chat also requires mutual permission. The sender chooses the exact excerpts for each letter. |
| Set a time zone, delivery hours and quiet hours | Delivery follows the recipient’s local time. Quiet hours take precedence. An undelivered letter expires 48 hours after confirmation. |
| Read, mute or save a letter for later | The sender sees delivery status. When you read the letter and what you do with it stay private. |
| Suggest meeting on Saturday in the shared list | Your partner confirms the plan and any changes. Mentioning a date in chat leaves the list unchanged. |
| Pause delivery or unpair | Either person can pause. This voids pending letters in both directions. Both must agree to resume. Unpairing clears shared content and preserves each person’s private chats and memories. |

## Run locally

Install **Node.js 22.16 or later**. The text version uses a local rule-based assistant. It runs without installing packages, downloading a model or configuring an API key.

```sh
git clone https://github.com/zhiqin177/cupslink.git
cd cupslink
npm start
```

Alternatively, [download the ZIP](https://github.com/zhiqin177/cupslink/archive/refs/heads/main.zip), extract it and run `npm start` in the folder containing `package.json`.

Open [the home screen](http://127.0.0.1:4327/) or [start a two-person trial](http://127.0.0.1:4327/trial). Keep the terminal open. Press `Ctrl+C` to stop. If the port is busy, check the service with `npm run status`.

**To try two regular accounts**, open two fresh tabs on the same computer. Visit the home screen and create a different account in each tab. Under **更多 → 个人设置 → 邀请另一半**, create a single-use invitation code on one side and enter it on the other. Both people must confirm what they agree to share. Regular accounts use the real clock.

> The service listens on loopback by default. Both people need to use the same running instance. Starting separate copies on two devices creates independent mailboxes. The installable web app (PWA) still needs the service and does not queue messages offline.

### Optional Mandarin transcription

You’ll need a platform supported by sherpa-onnx, a microphone, a browser that permits microphone access, `curl` and a build of `tar` with bzip2 support. Stop the service, then run the following commands. The installer downloads and verifies a separate archive containing the model and sample audio (about 163 MB).

```sh
npm ci --ignore-scripts
npm run speech:install
npm start
```

Press and hold the empty input field to speak. Release to review, edit or cancel. When the countdown ends, the text goes only to your own chat. To leave it in the input field for editing, tap the microphone and choose **完成** when you finish speaking. [Voice guide in Chinese](docs/guide.md#本地语音)

## How delivery works

The [local assistant](lib/listener.mjs) drafts a letter from your selections. The [mail service](lib/service.mjs) queues the reviewed version only after you confirm. The [delivery module](lib/relay.mjs) receives the letter and delivery settings without access to the full private chat.

At delivery time the service checks the pairing, sharing permissions and delivery window again. If either person disables quotations, a pending letter with quoted excerpts is canceled in full. Delivery pauses while the host sleeps or the service is stopped. The checks run again when it resumes. [Troubleshooting in Chinese](docs/guide.md#为什么还没收到)

## Privacy and limitations

- **Use fictional data.** The [SQLite database](lib/storage.mjs) and its key live in `.local/`. This version does not provide end-to-end encryption. Anyone with both files may be able to read private chats. Keep runtime files, invitation codes, recordings and personal screenshots out of public posts.
- **Memory and sharing are separate.** Saying “别记” keeps a passage out of personal memory. Excluding it removes it from the draft and quotation pickers. Both actions leave the original chat intact. To remove the text, delete the conversation under **更多 → 对话记录**.
- **Audio is processed temporarily on the host.** Letters carry text only. Rules and speech recognition can make mistakes. Review exclusions, attachments, names, times and negatives before sending.

### Remove data and uninstall

Trial accounts expire after 24 hours of real time. The service cleans up expired records when it runs. Regular accounts persist after sign-out. To delete your own account, choose **更多 → 个人设置 → 删除我的账号与数据**. Anything your partner saved independently remains with them.

To uninstall, stop the service with `Ctrl+C`, remove the PWA if installed and clear the browser’s site data. Delete the project folder only after confirming nobody needs the accounts or project files. Its `.local/` directory holds data for **every account on that instance**. The optional model lives in `.models/`. [Data management guide in Chinese](docs/guide.md#数据管理)

## Development and tests

The first acceptance test follows one letter through both accounts. Check that the recipient sees an empty inbox before confirmation, receives exactly the approved text at delivery time and can reply. Repeat the trial, cancel before delivery and check that the inbox stays empty.

Run these commands from the project root. The tests use temporary directories and isolated ports, so no running service is required.

```sh
npm test
node scripts/rules-check.mjs
```

The real transcription test is skipped when the model is absent. [Workflow tests](test/flow.test.mjs) cover permission changes, cancellation, pausing and pairing again. Browser checks also need Chrome and the development dependencies. See the [contributing guide in Chinese](CONTRIBUTING.md).

## Credits and license

Created by [臻.](https://github.com/zhiqin177) · [MIT License](LICENSE)

The icons draw on [Figma Simple Design System](https://github.com/figma/sds) and [Feather](https://github.com/feathericons/feather). Local transcription uses [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) and SenseVoiceSmall. The model and sample audio download separately. See the [third-party notices](THIRD_PARTY_NOTICES.md) for their terms.
