# Post Limits

Removes a post once it reaches a karma or comment limit the moderators set,
and keeps the post's text readable in a stickied comment. Throwaway accounts,
picked out by a username prefix, can have their own limits.

## Settings

- **Karma limit** and **Comment limit for general posts**: a post that
  reaches either is removed. Empty or 0 means no limit; the lowest limit is 2.
- **Throwaway username prefix**: accounts whose names start with it get the
  two throwaway limits instead of the general ones.
- **Ignore stickied posts**: never remove a stickied post. Off by default.

## What to expect

- Posts are checked every minute, for two days after they are submitted.
- Posts from before the app was installed are never touched.
- A post that a moderator or AutoModerator removed is left alone, and so is
  a post you approve after the app removed it.

For problems or feature requests, message
[u/Watchful1](https://www.reddit.com/user/Watchful1).
