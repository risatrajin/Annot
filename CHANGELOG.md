# Changelog

## Unreleased
- Asana OAuth (PKCE, `chrome.identity.launchWebAuthFlow`) as the default way to
  connect; personal access token kept as the fallback for internal teams. The
  popup says which one is in use. Access tokens refresh on their own and on a
  401; disconnect revokes with Asana. A 0.1.0 `token` in storage is migrated.
- Overlay shadow root is closed in production (`local.bmqDebug` opens it).
- Playwright suite against a fake Asana (`test/`), run before every commit.

## 0.1.0
Starter: hover/click notes, side panel, send to Asana (PAT), cropped screenshots as attachments, HTML report with Save as PDF.
