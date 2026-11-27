# Post Limits Playtest

The first live test of the Post Limits rewrite, as the test app `post-limits-dev`, on the private test subreddit that the playtest creates. You register the app, start a playtest, measure lookup speed, then make posts and comments and check what the app does. At the end, Claude collects the logs and records the results.

Run it from: https://claude.ai/artifact/RpnHS1Rmdv7E3XWMe4ijSZ

Where:

- **Browser**: Reddit and its developer portal, signed in as yourself, a moderator of the test subreddit. Each step links the page it needs.
- **Playtest terminal**: a PowerShell 7 window that runs the playtest. The app's log lines appear here.
- **Second terminal**: another PowerShell 7 window, for the two commands that are not the playtest.
- **Claude**: this Claude session.

The app comments as u/post-limits-dev. It treats your posts like anyone else's: being a moderator exempts nothing.

As you go, keep a list of the steps whose result differs from their Expect, and what you saw. You give it to Claude in the last step.

Nothing here is irreversible, and nothing touches any subreddit except the test subreddit. One step reads public posts from r/AskReddit and changes nothing there. The test posts stay in the test subreddit until you remove them. P2 uninstalls the app, which deletes its data there.

Not covered here, because a small test subreddit cannot show them: throwaway limits (they need an account whose name starts with the prefix), the two-day window, and a watch list too long for one run. Unit tests cover all three, and step 4 measures the lookup speed.

**Done 2026-11-26:** the whole walk passed. Afterwards the check changed: it no longer reads the subreddit's listings and looks every watched post up by id, up to 3,000 a run. The Expect lines below describe the app after that change; the Done notes quote the log of the run before it.

---

## Part 1 — start

- [ ] **1. Register the test app.** Open [the new app page](https://developers.reddit.com/new), enter the name in the block as the app name, and create the app. Do not run any command the page offers afterwards.
  **Where:** Browser.
  ```text
  post-limits-dev
  ```
  **Expect:** the portal shows the new app `post-limits-dev`.
  - If the name is taken, stop and tell Claude: the name is also in `devvit.json` and must match.
  - If the page only offers a code for `devvit init`, note the code, do not run it, and go on.

- [ ] **2. Start the playtest.** The playtest builds the app, creates a private test subreddit, installs the app there and streams its log. Leave this window open until step 18.
  **Where:** Playtest terminal.
  ```powershell
  cd C:\Users\greg\Desktop\Projects\post-limits-devvit && npx devvit playtest
  ```
  **Expect:** within two minutes, a line with a link to the subreddit `post_limits_dev_dev`, and no error after it.
  - If the subreddit has another name, stop and tell Claude: the links in the later steps use this name.
  - If it asks you to log in, run `npx devvit login`, then run this step again.
  - If it says `Your app doesn't exist yet`, step 1 did not register the name. Stop and tell Claude.
  - If it rejects `devvit.json`, stop and send Claude the message.

- [ ] **3. Open the test subreddit.** Open [the test subreddit](https://www.reddit.com/r/post_limits_dev_dev/).
  **Where:** Browser.
  **Expect:** the subreddit opens, with you as a moderator. If Reddit says the subreddit does not exist, stop and tell Claude the name from the step 2 link.

## Part 2 — before any limit is set

- [ ] **4. Measure lookup speed.** Open [the test subreddit](https://www.reddit.com/r/post_limits_dev_dev/). In its "…" menu, click **Time post lookups (test)**. The menu is the "…" button at the top of the subreddit page, beside **Create Post**. The app then reads public posts from r/AskReddit for up to 30 seconds.
  **Where:** Browser.
  **Expect:** a toast, and this line in the Playtest terminal: `Lookup timing: Listing of 300: … ms. Batches: 100/100 in … ms; 100/100 in … ms; 100/100 in … ms. 20 single lookups: average … ms, slowest … ms, 0 failed.`
  - Write down the whole line.
  - If a batch shows fewer than 100 found, or `failed after`, write it down and go on. The app's lookups depend on batches.
  - If there is no toast and no line after a minute, note it and go on.
  - If the menu has no **Time post lookups (test)** item, reload the page once. If it is still missing, note it and go on.

  **Done 2026-11-26:** passed. `Lookup timing: Listing of 300: 2629 ms. Batches: 100/100 in 506 ms; 100/100 in 513 ms; 100/100 in 487 ms. 20 single lookups: average 115 ms, slowest 455 ms, 0 failed.` Batches of 100 work, at about half a second each.

- [ ] **5. Run a check with no limits set.** Open [the test subreddit](https://www.reddit.com/r/post_limits_dev_dev/). In its "…" menu, click **Check post limits now**. The menu is the "…" button at the top of the subreddit page, beside **Create Post**.
  **Where:** Browser.
  **Expect:** the toast `No limits are set in the app settings, so nothing was checked.`
  - If the toast says anything else, note it and go on.
  - If the menu has no **Check post limits now** item after a reload, the app is not installed as built. Stop and tell Claude.

## Part 3 — comment limit

- [ ] **6. Set the comment limit for general posts to 2.** Open [the app's settings](https://developers.reddit.com/r/post_limits_dev_dev/apps/post-limits-dev). Enter the value in the block in **Comment limit for general posts**, leave every other field as it is, and save.
  **Where:** Browser.
  ```text
  2
  ```
  **Expect:** the page shows six settings, the last one **Ignore stickied posts**, switched off, and the save succeeds. If a setting is missing, note which and go on.

- [ ] **7. Submit the first test post.** Open [the submit page](https://www.reddit.com/r/post_limits_dev_dev/submit?type=TEXT). Put the first block in the title and the second block in the body, then post.
  **Where:** Browser.
  ```text
  Limit test 1
  ```
  ```text
  First paragraph of the test post.

  Second paragraph, with **bold** text.
  ```
  **Expect:** the post is up. After two minutes it is still up, with no comment from u/post-limits-dev. If the app removes it now, note it and use P1.

- [ ] **8. Comment once on "Limit test 1".** Open [the newest posts](https://www.reddit.com/r/post_limits_dev_dev/new/), then open "Limit test 1" and post the block as a comment. Stay on the post afterwards.
  **Where:** Browser.
  ```text
  one
  ```
  **Expect:** after two minutes the post is still up, with one comment. If the app removes it now, note it and go on.

- [ ] **9. Comment a second time on "Limit test 1".** You are still on the post from step 8. Post the block as a comment. Then wait two minutes and reload.
  **Where:** Browser.
  ```text
  two
  ```
  **Expect:** within two minutes:
  - a stickied, distinguished comment from u/post-limits-dev that starts `This post has reached one of our comment/karma limits. The text of the post has been preserved below.`, then a line, then both paragraphs of the post with "bold" in bold;
  - the post is marked as removed;
  - the Playtest terminal shows `Checked … posts in …s, removed 1.`

  If the comment is there but not stickied, look for `Stickying t1_… failed:` in the log and note it. If the post is not removed after three minutes, note the last log lines and use P3, which runs a check by hand and shows why.

  **Done 2026-11-26:** the log shows `Checked 1 posts (0 looked up by id) in 1.8s, removed 1.` and no `Stickying … failed:` line. Greg confirmed the comment was stickied. Passed.

- [ ] **10. Approve "Limit test 1".** Stay on the post and click **Approve** in the moderator bar under it. Then wait two minutes and reload.
  **Where:** Browser.
  **Expect:** the post stays up, with no second comment from u/post-limits-dev, and the Playtest terminal shows no new line. If the app removes the post again, note it and go on.

  **Done 2026-11-26:** passed. The log shows `t3_1y6k55i is up again after this app removed it. Leaving it alone. …` once, and no second removal of that post. The app no longer watches a post it has removed, so this line no longer appears.

## Part 4 — long post

- [ ] **11. Submit a post too long for one comment.** The command puts about 29,000 characters on the clipboard. Run it, open [the submit page](https://www.reddit.com/r/post_limits_dev_dev/submit?type=TEXT), and paste into the body first. Then put the second block in the title, and post.
  **Where:** Second terminal.
  ```powershell
  cd C:\Users\greg\Desktop\Projects\post-limits-devvit && Set-Clipboard -Value ((1..30 | ForEach-Object { "Paragraph $_ of the long post test. " + ("Filler text for the long post test. " * 26) }) -join "`n`n") && (Get-Clipboard -Raw).Length
  ```
  ```text
  Limit test 2 long
  ```
  **Expect:** the command prints a number near 29,000. The post is up, and its last paragraph starts `Paragraph 30 of the long post test.` If Reddit rejects the body as too long, note it and skip to step 13.

- [ ] **12. Comment twice on "Limit test 2 long".** Stay on the post. Post the first block as a comment, then the second block as another comment. Then wait two minutes and reload.
  **Where:** Browser.
  ```text
  one
  ```
  ```text
  two
  ```
  **Expect:** within two minutes:
  - a stickied comment from u/post-limits-dev that starts with the same sentence as in step 9, then `Paragraph 1 of the long post test.`;
  - a reply to it from u/post-limits-dev, a reply to that reply, and so on, three or four comments in all, none stickied except the first;
  - the last of them ends with the paragraph that starts `Paragraph 30 of the long post test.`;
  - the post is marked as removed, and the log shows `removed 1.`

  If paragraphs are missing or repeated, note which. If the post is removed with fewer comments than that, note it: the text was cut short.

  **Done 2026-11-26:** the log shows `Checked 2 posts (0 looked up by id) in 2.2s, removed 1.` and no failure line. Greg confirmed a chain of three comments with nothing missing. Passed.

## Part 5 — stickied posts

- [ ] **13. Submit the third test post.** Open [the submit page](https://www.reddit.com/r/post_limits_dev_dev/submit?type=TEXT). Put the first block in the title and the second block in the body, then post.
  **Where:** Browser.
  ```text
  Limit test 3 stickied
  ```
  ```text
  A post the moderators pinned.
  ```
  **Expect:** the post is up. Stay on it.

- [ ] **14. Pin "Limit test 3 stickied".** Stay on the post and pin it with the moderator controls: **Add to highlights**, or **Sticky post**.
  **Where:** Browser.
  **Expect:** the post shows as pinned or highlighted. If you cannot find the control, note it and skip to step 18.

- [ ] **15. Switch on "Ignore stickied posts".** Open [the app's settings](https://developers.reddit.com/r/post_limits_dev_dev/apps/post-limits-dev). Switch on **Ignore stickied posts**, leave the comment limit at 2, and save.
  **Where:** Browser.
  **Expect:** the save succeeds.

- [ ] **16. Comment twice on "Limit test 3 stickied".** Open [the newest posts](https://www.reddit.com/r/post_limits_dev_dev/new/), then open "Limit test 3 stickied". Post the first block as a comment, then the second block as another comment. Then wait three minutes and reload.
  **Where:** Browser.
  ```text
  one
  ```
  ```text
  two
  ```
  **Expect:** after three minutes the post is still up, with two comments and none from u/post-limits-dev. If the app removed it, note it: either the setting did not reach the app, or Reddit does not report a highlighted post as stickied.

  **Done 2026-11-26:** the log shows no removal between the removals of steps 12 and 17, which fits the post being ignored while the setting was on. Greg confirmed it. Passed.

- [ ] **17. Switch off "Ignore stickied posts".** Open [the app's settings](https://developers.reddit.com/r/post_limits_dev_dev/apps/post-limits-dev). Switch off **Ignore stickied posts**, save, then wait two minutes and reload "Limit test 3 stickied".
  **Where:** Browser.
  **Expect:** within two minutes "Limit test 3 stickied" has a stickied comment from u/post-limits-dev with the text `A post the moderators pinned.` and is marked as removed. If it is still up after three minutes, note it and go on.

  **Done 2026-11-26:** the log shows `Checked 2 posts (0 looked up by id) in 1.7s, removed 1.` after the setting was switched off. Passed.

## Part 6 — finish

- [ ] **18. Stop the playtest.** Press Ctrl+C in the window from step 2.
  **Where:** Playtest terminal.
  **Expect:** the prompt returns. The app stays installed on the test subreddit and keeps running every minute; with every over-limit post already handled it does nothing more. To make it idle, use P1 after step 19.

- [ ] **19. Hand the results to Claude.** Claude reads the app's logs for the last six hours, compares them with each Expect, and writes the results into this runbook. Claude asks you for your list of differences, and for the `Lookup timing:` line from step 4 if the logs no longer hold it. Send the block, then your list.
  **Where:** Claude.
  ```text
  Playtest done: do step 19 of the Post Limits Playtest runbook. My notes follow.
  ```
  **Expect:** Claude reports:
  - each step's result, passed or not, with the log line that shows it;
  - the lookup timings, and whether the per-run and 26-second limits should change;
  - any fix it proposes. It changes no code until you agree.

  **Done 2026-11-26:** the log holds five lines in all and no `failed` line of any kind. Steps 5 to 8, 11 and 13 to 15 leave no log line, so their results rest on what Greg saw: he confirmed every step he ticked went as its Expect said. From the timings, the per-run limit went from 1,000 to 3,000 (about 15 seconds of lookups); the 26-second limit stays.

## If something goes wrong

P1 and P2 apply after step 2. P3 applies after step 9.

- [ ] **P1. Stop the app acting.** Open [the app's settings](https://developers.reddit.com/r/post_limits_dev_dev/apps/post-limits-dev). Enter the value in the block in each of the four limit fields (karma and comment limits, for general and for throwaway posts) and save. The app then checks nothing.
  **Where:** Browser.
  ```text
  0
  ```
  **Expect:** the save succeeds, and no `removed` line appears in the Playtest terminal afterwards. To resume, set **Comment limit for general posts** back to 2, leave **Ignore stickied posts** as it was, and carry on from the step you stopped at.

- [ ] **P2. Uninstall the app from the test subreddit.** This deletes the app's data there. The test posts and the app's comments stay.
  **Where:** Second terminal.
  ```powershell
  cd C:\Users\greg\Desktop\Projects\post-limits-devvit && npx devvit uninstall post_limits_dev_dev post-limits-dev
  ```
  **Expect:** the command reports the uninstall. If it fails, send Claude the message. To start again, redo from step 2: the playtest installs the app again.

- [ ] **P3. Force a check and read its answer.** Open [the test subreddit](https://www.reddit.com/r/post_limits_dev_dev/). In its "…" menu, click **Check post limits now**. The menu is the "…" button at the top of the subreddit page, beside **Create Post**.
  **Where:** Browser.
  **Expect:** a toast.
  - `Checked … posts in …s, removed 1.`: the check works and the schedule does not. Note it and go on.
  - `Checked … posts … removed 0.`: the app did not see the post at its limit. Note the toast and go on.
  - `… could not be removed.`: copy the `Removing t3_… failed:` line from the Playtest terminal into your notes and go on.
  - `No limits are set in the app settings, so nothing was checked.`: the setting from step 6 did not save. Redo from step 6.
  - `The check failed. See the app logs.`: copy the `Checking posts failed:` line into your notes and go on.

## Claude's side

**Step 19 ("Playtest done"):**

1. The test subreddit is `post_limits_dev_dev` (`dev.subreddit` in `C:\Users\greg\Desktop\Projects\post-limits-devvit\devvit.json`).
2. Read the logs: `cd /c/Users/greg/Desktop/Projects/post-limits-devvit && npx devvit logs <subreddit> post-limits-dev --since 6h` in the background, stopped after about 20 seconds, or the `devvit_logs` tool.
3. For each of steps 4 to 17, find the log line its Expect names and compare it with Greg's notes. The lines to look for: `Lookup timing:`, `Checked … removed 1.`, `is up again after this app removed it`, `Stickying … failed:`, `Removing … failed:`, `Checking posts failed:`, `Tracking … failed:`.
4. From the `Lookup timing:` line, work out how many posts a run can look up inside 26 seconds, and say whether `LOOKUPS_PER_RUN` and `LOOKUP_BUDGET_MS` in `src/server/check.ts` should change. If batches returned fewer posts than asked for, or failed, say so first: the lookup step depends on them.
5. Add a `**Done <date>:**` note under each step with its result, re-render and republish this runbook to the same page.
6. Report the results and any proposed fix. Change no code until Greg agrees. Remind Greg that both test menu items and `src/server/devvit/probe.ts` come out before launch.
