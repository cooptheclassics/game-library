# Propose a co-op toolkit

Start with the [Community page](https://cooptheclassics.com/community.html) or find your game and platform in [toolkits.json](toolkits.json). Each record describes a proposed co-op experience. Only a separately signed release in the launcher catalog is installable.

## Open a pull request

1. Fork this repository and create a branch from current main. Use one new UTF-8 JSON file of at most 4 KiB per proposal. Keep past submissions intact.
2. **For a new game**, add `submissions/<id>.json`. Use the eight fields below, start with `Design lead` and enter a target from 2 through 8 or an increasing range separated by an en dash. Leave the repository null until you have a public source repository, or supply its GitHub owner and suggested name.
3. **For an existing game with no repository**, add `submissions/<id>-repo.json`. Copy that game’s entire record from the index and change only `repository`. Use the exact suggested name. Submit an association only when the owner has agreed to the listing.
4. Review the staged diff and every commit before pushing. Describe the origin of the proposal, permission to share the work, what you tested, and any AI assistance. Ask your AI to wait for your review before committing, pushing or sending a PR.

For example, the fictional record below would use `submissions/CTC-3865139770d6.json`. A later association would set `repository` to a value such as `example-user/thistle-meadow-example-platform-toolkit`.

```json
{
  "id": "CTC-3865139770d6",
  "platform": "Example platform",
  "game": "Thistle Meadow",
  "original_mode": "One player",
  "target_size": "4–8",
  "evidence": "Design lead",
  "first_playable": "Share an invented test room.",
  "repository": null
}
```

The ID uses the first 12 lowercase hexadecimal characters of SHA-256 over the UTF-8 platform, one zero byte and the UTF-8 game title, prefixed with `CTC-`. [The shared format](scripts/toolkit-format.mjs) provides `gameId(platform, game)` and `toolkitName(profile)`. Match capitalization and punctuation exactly.

Send documentation separately in `README.md`, `CONTRIBUTING.md`, `docs/` or `community/<slug>.md`. Describe only original, approved observations in your own words. Keep games, artwork, audio, BIOS files, saves, dumps, patches containing game bytes, disassembly, decompiled code, secrets and private research out of the PR, its history, linked repositories and release attachments.

## Review and publication

Reviewers check authorship, licensing, repository ownership, public visibility and the proposed multiplayer behavior. Inspect every commit and release independently. Automated checks cover formatting and known suspicious patterns. They cannot establish ownership or redistribution rights. Never run a proposed toolkit during metadata review.

The read-only PR workflow checks out trusted base code and [reads proposed Git objects as data](https://docs.github.com/en/actions/reference/security/secure-use). It accepts one new listing or a separate Markdown change. For the equivalent local check, run the following in a clean checkout of trusted main with Node 24 and current Git. Fetch the proposal into Git first without checking it out. Substitute its full 40-character SHA.

```sh
node --test scripts/update-toolkits.test.mjs
node scripts/update-toolkits.mjs check-pr HEAD_SHA
```

After merge, **Publish toolkit index** replays the approved files, resolves associations and commits only updated `toolkits.json` bytes on main. The publisher needs permission to push that update. For recovery, run the workflow manually on main or preview the change locally with `node scripts/update-toolkits.mjs publish` and inspect `git diff -- toolkits.json`. The release maintainer continues to manage `library.json` and `library.json.sig` separately.

An optional Actions secret named `CLASSICS_DISPATCH_TOKEN` enables immediate refresh via [repository dispatch](https://docs.github.com/en/rest/repos/repos#create-a-repository-dispatch-event). Limit it to the receiving repository with Contents write permission. Only a separate job without a checkout uses it. Leave the secret unset to rely on scheduled synchronization.
