# cupslink · 传声筒

[简体中文](README.md)

A two-person mailbox for long-distance couples. Write down what happened, pick the part you want to share, and choose your own words. Your partner receives the letter during their preferred hours. The sender sees delivery, with no read receipt.

![Two paper cups connected across a bay on the welcome screen](docs/images/cover.jpg)

The interface is in Simplified Chinese. The default text experience uses local rules. It requires no hosted model, credentials, or package installation.

## Run locally

Install Node.js 22.16 or later. Download or clone the repository, then run this command from its root.

```sh
npm start
```

Open [the app](http://127.0.0.1:4327/) or [a new two-person trial](http://127.0.0.1:4327/trial). The server listens on loopback only. Both sides need to use the same running instance. Two independently started installations do not exchange mail.

1. As **纸杯甲**, select **选句写信** to choose excerpts and draft a letter. Protected passages stay out of the selection.
2. Choose **核对预览** to review the recipient, text, and optional quotations. Confirm to queue the exact version you reviewed.
3. Use **快进** to advance the trial clock by 35 minutes. Switch to **纸杯乙** to read and reply. The trial uses synthetic content and a manual clock.

## Privacy and limitations

Use fictional data for evaluation. The local database and its key live in `.local/`. Anyone with both may be able to read stored content. This version does not provide end-to-end encryption. Do not publish your runtime files or personal conversations. The trial expires after 24 hours. A queued letter expires 48 hours after confirmation if still undelivered.

## Optional Mandarin transcription

With `curl` and `tar` available, install dependencies and the local model, then restart the service. The model and sample audio download separately. Review transcriptions before sharing.

```sh
npm ci --ignore-scripts
npm run speech:install
```

Run `npm test` for the isolated test suite. The real speech-model test is skipped when the model is absent. Use `Ctrl+C` in the service terminal to stop.

[MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Development notes in Chinese](CONTRIBUTING.md)
