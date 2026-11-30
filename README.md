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

| Setting                                         | Meaning                                                                                               |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Karma limit for general posts                   | A post that reaches this much karma is removed.                                                       |
| Comment limit for general posts                 | A post that reaches this many comments, replies included, is removed.                                 |
| Throwaway username prefix                       | Accounts whose names start with this (any case) get the throwaway limits instead of the general ones. |
| Karma limit for posts from throwaway accounts   | As above, for throwaway accounts.                                                                     |
| Comment limit for posts from throwaway accounts | As above, for throwaway accounts.                                                                     |
| Ignore stickied posts                           | When on, a stickied post such as a megathread is never removed. Off by default.                       |

An empty or zero limit means no limit. So with a prefix set and both throwaway
limits empty, posts from throwaway accounts are never removed. The setting
names are the original app's, so an install that upgrades from it keeps its
values.

## What it does

The app watches every post for two days after it is submitted; older posts
rarely change. Posts submitted before the app was installed are never touched.
An install that upgrades from the original app carries on with the posts the
original was watching.

Every minute the app looks up the watched posts, taking first the ones that
have gone longest without a check. A subreddit with a few thousand posts in
two days has every one checked every minute, and a busier one has them checked
in rotation.

A post at or past a limit that applies to its account gets a comment with the
post's text, and is then removed. The comment is distinguished and stickied.
A text too long for one comment continues in replies to it. Progress is saved
after each comment, so an interrupted removal resumes where it stopped, and it
is finished even if the post has dropped back under the limit by then.

A run that is short of time leaves the posts it found at a limit for the next
run, which looks them up first. If Reddit refuses a removal, the run removes
no more posts and the next run tries that post again first.

The app leaves alone:

- posts removed by a moderator, AutoModerator or Reddit, and posts their
  author deleted. A removed post is still watched, so the limits apply if a
  moderator approves it;
- stickied posts, when **Ignore stickied posts** is on;
- a post the app has removed. It is no longer watched, so a moderator's
  approval stands.

While the app is being tested, moderators can run the check at once from the
subreddit menu: **Check post limits now**.
