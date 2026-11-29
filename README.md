# Post Limits

A Devvit moderation app that removes a post once it reaches a karma or comment
limit the moderators set, and keeps the post's text readable in a stickied
comment. A second set of limits can apply to throwaway accounts, picked out by
a username prefix.

This is a rewrite, on Devvit Web, of pl00h's
[Post Limits Bot](https://github.com/pl00h/Post-Limits-Bot) (Devvit 0.10),
which was offered for adoption on r/Devvit.

## Settings

Set per subreddit, on the app's settings page:

| Setting                           | Meaning                                                                                              |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Karma limit for general posts     | A post that reaches this score is removed.                                                           |
| Comment limit for general posts   | A post that reaches this many comments, replies included, is removed.                                |
| Throwaway username prefix         | Authors whose names start with this (any case) get the throwaway limits instead of the general ones. |
| Karma limit for throwaway posts   | As above, for throwaway authors.                                                                     |
| Comment limit for throwaway posts | As above, for throwaway authors.                                                                     |
| Ignore stickied posts             | When on, a stickied post such as a megathread is never removed. Off by default.                      |

An empty or zero limit means no limit. The setting names are the original
app's, so an install that upgrades from it keeps its values.

## What it does

The app watches every post for two days after it is submitted; older posts
rarely change. Posts submitted before the app was installed are never touched.
An install that upgrades from the original app carries on with the posts the
original was watching.

Every minute the app looks up the watched posts, a hundred to a request,
taking the ones that have gone longest without a check, until it has done
3,000 or the run is 26 seconds old. So a subreddit with up to 3,000 posts in
two days has every one checked every minute, and a busier one has them
checked in rotation.

A post at or past a limit that applies to its author gets a comment with the
post's text (several chained comments when the text is longer than one
comment), distinguished and stickied, and is then removed. Progress is saved
after each comment, so an interrupted removal resumes where it stopped, and
it is finished even if the post has dropped back under the limit by then.

No removal starts after 20 seconds. A post found at its limit later than that
is left for the next run, which looks it up first.

The app leaves alone:

- posts removed by a moderator, AutoModerator or Reddit, and posts their
  author deleted. A removed post is still watched, so the limits apply if a
  moderator approves it;
- stickied posts, when **Ignore stickied posts** is on;
- a post the app has removed. It is no longer watched, so a moderator's
  approval stands.

While the app is being tested, moderators can run the check at once from the
subreddit menu: **Check post limits now**.

## Development

```sh
npm install
npm run verify   # type-check, lint, test, build
npm run dev      # playtest on a test subreddit
```

The decisions live in `src/server` as pure code behind injected ports
(`check.ts`, `legacy.ts`, `limits.ts`, `notice.ts`, `tracker.ts`) and are unit-tested without the
platform. `src/server/devvit` holds the Devvit-backed ports.

## License

BSD 3-Clause License. See [LICENSE](LICENSE).
