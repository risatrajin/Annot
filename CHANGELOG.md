# Changelog

## Unreleased
- Asana OAuth (PKCE, `chrome.identity.launchWebAuthFlow`) as the default way to
  connect; personal access token kept as the fallback for internal teams. The
  popup says which one is in use. Access tokens refresh on their own and on a
  401; disconnect revokes with Asana. A 0.1.0 `token` in storage is migrated.
- Overlay shadow root is closed in production (`local.bmqDebug` opens it).
- Playwright suite against a fake Asana (`test/`), run before every commit.
- Asana calls retry on 408/429/5xx and on network errors, honouring
  `Retry-After` and backing off exponentially otherwise. Requests are paced
  under Asana's 150/minute limit and attachments are spaced apart.
- Send is resumable. A note counts as sent the moment its subtask exists, one
  failure no longer strands the rest of the batch, and every subtask carries a
  `BMQ ref:` line so pressing Send again never creates it twice.
- The panel shows each note as queued, sending, sent or failed, with the reason
  on the row.
- Fixed: a composer whose screenshot was still being captured could close the
  next composer the reviewer had already opened.

## 0.1.0
Starter: hover/click notes, side panel, send to Asana (PAT), cropped screenshots as attachments, HTML report with Save as PDF.
