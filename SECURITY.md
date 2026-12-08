# Security policy

## Supported versions

niro is young and moves quickly. Security fixes go into the latest code on `main` (and the latest release
once releases are published). Please update before reporting.

| Version | Supported |
| --- | --- |
| latest `main` | ✅ |
| older commits | ❌ |

## Reporting a problem

**Please don't report security problems in public issues.**

Use GitHub's private reporting instead: open the repository's **Security** tab → **Report a vulnerability**.
Only the maintainers see the report.

If that button isn't there, contact the maintainers privately through the contact details on the repository
owner's GitHub profile ([@nabsrib](https://github.com/nabsrib)), or open an issue that only asks for a private
way to reach them (no details of the problem in public).

Please include:
- what the problem is and what someone could do with it,
- steps to reproduce (or a small proof of concept),
- the version or commit, and your setup (browser, OS, Node version, whether the niro server is used).

You can expect a first answer within a few days. Once it is fixed, the fix is released and, if you want,
you are credited.

## Good to know

- The niro server is meant for your own computer or home network: it uses plain HTTP. Don't put it on the
  internet without HTTPS in front of it (see the roadmap in the README).
- `server/data/` holds accounts, sessions, boards and the session signing secret (`auth-secret.txt`). Keep it
  private and back it up.
- Some features hide things from other people on the page only, and are **not** security boundaries: private
  mode in workshops, frames hidden from others, and who may run a timer or vote. The data is still in the shared
  board.
- The link preview service only fetches public addresses (private, loopback and link-local addresses are
  refused, redirects are checked) and reads only the start of a page.
