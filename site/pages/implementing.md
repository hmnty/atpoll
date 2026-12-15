---
path: /implementing/
title: Implementing atpoll
description: What an atproto app needs to show, answer, count and run atpoll polls and surveys, from public polls to private ballots in spaces.
---

# Implementing atpoll

<p class="lead">What your app needs to show, answer, count and run polls and surveys. Read <a href="/standard/">the standard</a> first: this page is the how, that one is the rules.</p>

<div class="note">

**Draft.** The lexicons aren't published yet, so a PDS won't grant their scopes until they are. The engine library, which does the counting and the ballot work for you, is being built in [the repo](https://github.com/hmnty/atpoll). [Zeens](https://zeens.app) is its first user.

</div>

## Two levels

1. **Show and answer.** Your app reads surveys, draws them, and writes people's answers to their own repos. It shows counts from the owner's [results record](/lexicons/space.atpoll.results/), or from another app. No indexing needed.
2. **Run surveys.** Your app also counts answers from the network, makes ballot spaces for private surveys, and decides who may answer. This is what the engine library does.

## Permissions

Ask only for what you use:

| To | OAuth scope |
|---|---|
| Answer public surveys | `repo:space.atpoll.response` |
| Create surveys and publish results | `repo:space.atpoll.survey` `repo:space.atpoll.results` |
| Answer private surveys | `space:space.atpoll.ballot?authority=<owner or group>&collection=space.atpoll.response&action=read_self&action=create&action=update&action=delete` |
| Make ballot spaces | `space:space.atpoll.ballot?manage=create&manage=update&manage=delete` |

`read_self` lets someone read back their own answers, and nothing else in the space. Naming the authority keeps the consent screen specific. `authority=*` works for any survey, but PDSes warn about it.

## Showing a survey

1. Get the survey record. Its URI comes from wherever you found the poll: a post, a link, a list.
2. Draw its pages in order. Follow `visibleIf` and each page's `next` as [the standard](/standard/#logic) describes.
3. For an input type you don't know, show the prompt and a link to answer it elsewhere.
4. Give media its `aspectRatio` before it loads, so the page doesn't jump.
5. Check `settings.access` before showing a form. Someone who may not answer sees a closed state, never the questions.

## Writing an answer

### Public

Write the response to the respondent's own repo under the [response key](/standard/#one-per-person), so answering again overwrites it:

```js
await agent.com.atproto.repo.putRecord({
  repo: agent.did,
  collection: 'space.atpoll.response',
  rkey: await responseKey(survey.uri),
  record: {
    $type: 'space.atpoll.response',
    survey: { uri: survey.uri, cid: survey.cid },
    answers: [
      { question: 'theme', value: { $type: 'space.atpoll.defs#choiceAnswer', choices: ['b'] } },
    ],
    status: 'complete',
    createdAt: new Date().toISOString(),
  },
});
```

For a long survey, save as people go with `status: "inProgress"` and `page`, and set `complete` at the end.

### Private

Write the same record into the ballot space named in `settings.ballot`, under the key `self`, with `com.atproto.space.putRecord` (`space`, `repo`, `collection`, `rkey`, `record`). Upload photos and videos as blobs first, as for any record.

The respondent's PDS must serve spaces: its account's DID document lists an `#atproto_kem` key. If it doesn't, say so in one line before they start, not after.

## Counting

To count public surveys, read `space.atpoll.survey`, `space.atpoll.response` and `space.atpoll.results` from the firehose or Jetstream (`wantedCollections=space.atpoll.*`), and apply the rules in [Results](/standard/#results):

- Count only `complete`, valid responses under the right key.
- Use the time you first saw a response to decide if it arrived while the survey was open.
- Drop a response when its record is deleted.

To count a private survey, your app reads its ballot space as a syncer, with a credential from the space's authority:

1. Ask for a credential with `com.atproto.space.authorizeSpaceSync`, passing `notify` to hear about new answers.
2. List the writers, and pull each one's repo in the space from their own PDS.
3. On each `notifySpaceUpdate`, pull the writer that changed.

See [space sync](https://atproto.com/guides/space-sync) for the details.

## Running a private survey

1. **Make the ballot.** As the survey's owner, or as its group, call `com.atproto.space.createSpace` with `spaceType: "space.atpoll.ballot"`, a new TID as the space key, and a policy (below).
2. **Name it** in the survey's `settings.ballot`.
3. **Decide access.** With a `com.atproto.managedspace.policy`, your app is the managing app. The space's host asks it about each person's `read` and `write`:
   - `write`: yes for people allowed to answer, while the survey is open.
   - `read`: yes only for the owner (or the group's admins) and your own app.
4. **Read the answers** as a syncer (above).

With a `com.atproto.memberspace.policy`, list each person allowed to answer with `write: true, read: false`, or set `publicWrite` for a survey open to anyone. The member list is published only if you set `publishMembers`. Leave it off: a public list shows who was asked.

The fields of each policy are in [the spaces proposal](https://github.com/bluesky-social/proposals/blob/main/0016-permissioned-data/README.md).

## Showing polls from links

When someone pastes a link, your app can show the poll in place of a link card:

1. Fetch the page once. Only fetch public addresses, follow few redirects, and cache the result.
2. Look for `<link rel="space.atpoll.survey" href="at://…">`.
3. Show the survey as [the standard](/standard/#linking-to-a-survey) describes, including the closed state for people who may not answer.

Pages that show your surveys should carry the same tag, so other apps can do this for you.

## Checking your records

The repo's `npm run check` validates the lexicons and example records. Use the examples as fixtures for your own tests.
