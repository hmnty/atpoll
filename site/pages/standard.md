---
path: /standard/
title: The standard
description: How atpoll surveys work: pages and questions, one response per person, branching, who can answer, private ballots in spaces, and how answers are counted.
---

# The standard

<p class="lead">The rules every app follows, so a survey made in one app can be shown, answered and counted in another.</p>

<div class="note">

**Draft.** Where this page and the [lexicons](/lexicons/) disagree, the lexicons win. Please report it.

</div>

## Surveys and polls

A survey is one [`space.atpoll.survey`](/lexicons/space.atpoll.survey/) record in its owner's repo. It has one or more pages, and each page holds questions, text and media.

A poll is a survey with one page holding one question, with `kind: "poll"`. `kind` is a hint for how to present it; the pages decide what it asks.

### IDs

Pages, questions and options each carry an `id`. Answers and results refer to these IDs, never to positions or wording.

- Page IDs are unique in the survey. So are question IDs, across all pages.
- Option IDs are unique within their question.
- `end` and `disqualify` can't be page IDs: branches use them (see [Logic](#logic)).

### Editing a survey

A response names the survey version it answered, by CID. Apps count answers by ID, so a survey can be edited while people answer it, within these rules:

- Fixing wording, adding options, and adding questions or pages are safe.
- Never give an existing ID a different meaning. If an option's meaning changes, remove it and add a new option with a new ID.
- Answers for a question or option that no longer exists aren't counted.

## Questions

Each question has an `input`, which decides the answer it takes:

| Input | For | Answer |
|---|---|---|
| [`#choice`](/lexicons/space.atpoll.defs/#choice) | single or multiple choice, yes or no, image choice, dropdown, approval voting | [`#choiceAnswer`](/lexicons/space.atpoll.defs/#choiceAnswer): option IDs, and `other` text if offered |
| [`#ranking`](/lexicons/space.atpoll.defs/#ranking) | ranking, ranked-choice voting | [`#rankingAnswer`](/lexicons/space.atpoll.defs/#rankingAnswer): option IDs, first choice first |
| [`#scale`](/lexicons/space.atpoll.defs/#scale) | rating, Likert, NPS, stars, slider | [`#scaleAnswer`](/lexicons/space.atpoll.defs/#scaleAnswer): an integer |
| [`#matrix`](/lexicons/space.atpoll.defs/#matrix) | a grid of rows and columns | [`#matrixAnswer`](/lexicons/space.atpoll.defs/#matrixAnswer): column IDs per row |
| [`#text`](/lexicons/space.atpoll.defs/#text) | short or long written answers | [`#textAnswer`](/lexicons/space.atpoll.defs/#textAnswer) |
| [`#number`](/lexicons/space.atpoll.defs/#number) | a number | [`#numberAnswer`](/lexicons/space.atpoll.defs/#numberAnswer): a decimal string |
| [`#date`](/lexicons/space.atpoll.defs/#date) | a date, a time, or a range | [`#dateAnswer`](/lexicons/space.atpoll.defs/#dateAnswer): ISO 8601 |
| [`#upload`](/lexicons/space.atpoll.defs/#upload) | photos, videos or files | [`#uploadAnswer`](/lexicons/space.atpoll.defs/#uploadAnswer): blobs in the respondent's repo |
| [`#consent`](/lexicons/space.atpoll.defs/#consent) | a statement to agree to | [`#consentAnswer`](/lexicons/space.atpoll.defs/#consentAnswer) |

An answer is valid when it fits its question:

- **Choice:** between `min` and `max` options, each an ID of the question. `other` only if the question offers it.
- **Ranking:** each ID once, each an ID of the question. Every option, if `rankAll`.
- **Scale:** between `min` and `max`, on a `step` from `min`.
- **Matrix:** each row an ID of the question's rows, with one column, or several if `multi`.
- **Text:** within `maxGraphemes`.
- **Number:** a decimal string within `minValue` and `maxValue`.
- **Required:** a visible `required` question has an answer.

**Quizzes.** Options marked `correct` are right answers, and `points` on a choice is what a right answer scores. A quiz's answers are in its public record, so a quiz with stakes keeps its answer key in its app instead.

**Unknown types.** An app that doesn't know an input type shows the question's prompt and a link to answer it in an app that does. It never shows a broken form.

## Logic

### Conditions

A [`#condition`](/lexicons/space.atpoll.defs/#condition) sets exactly one of:

- `all`: true when every condition in it is true (an empty list is true);
- `any`: true when at least one is true (an empty list is false);
- `not`: true when its condition is false;
- `question` with `op` and `values`: a test on one earlier answer.

| `op` | True when |
|---|---|
| `answered` | the question has an answer |
| `equals` | choice: the chosen options are exactly `values`. Scale, number or text: the answer equals `values[0]`. |
| `includes` | choice: every option in `values` was chosen |
| `lt`, `gt` | scale or number: the answer is below or above `values[0]` |
| `between` | scale or number: the answer is from `values[0]` to `values[1]`, inclusive |

Every `op` but `answered` is false for a question with no answer.

A condition names only questions before it: on an earlier page, or earlier on the same page. Apps refuse a survey that breaks this, so logic never loops.

### Showing and skipping

- **`visibleIf`** on a question: it's shown only while the condition holds. A hidden question isn't required, and an answer to it isn't counted.
- **`next`** on a page: when someone leaves the page, the first branch whose `when` holds decides where they go. With none, they go to the next page in order.
- **`goto`** is a later page's ID, `end` to finish, or `disqualify`, which ends the survey politely for someone it isn't for. Their response is saved with `status: "disqualified"` and not counted.

## Responses

A [`space.atpoll.response`](/lexicons/space.atpoll.response/) is one person's answers to one survey, in their own repo.

### One per person

The record key makes it one response per person per survey:

- **In the survey's ballot space:** the key is `self`.
- **In a public repo:** the key is the lowercase base32 (RFC 4648, no padding) of the first 16 bytes of the SHA-256 of the survey's `at://` URI.

Answering again overwrites the same record. Apps ignore a response stored under any other key.

```js
async function responseKey(surveyUri) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(surveyUri));
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
  let bits = 0, value = 0, key = '';
  for (const byte of new Uint8Array(hash).subarray(0, 16)) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      key += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) key += alphabet[(value << (5 - bits)) & 31];
  return key; // 26 characters
}
```

Test vector: `at://did:plc:exampleowneraaaaaaaaaaaa/space.atpoll.survey/3lxyzabc2222a` → `lzcgice3s6qdko6liv5cfanjgy`.

### Status

- `inProgress`: a saved draft, with `page` where to resume. Never counted. Because it's in the respondent's own repo, they can finish it later, in another app or on another device.
- `complete`: counted, if it's valid and arrived while the survey was open.
- `disqualified`: a screener sent them away. Never counted.

### Changing and withdrawing

- With `allowEdit` (the default), a respondent may change a complete response while the survey is open. The latest valid version counts.
- Without it, apps count the first complete version they saw and ignore later changes.
- Deleting the response withdraws the answers. Apps stop counting them.

## Who can answer

`settings.access` says who may answer:

| `access` | Who |
|---|---|
| `public` | anyone |
| `group` | members of the Atmosphere group named in `group`, at the time they answer |
| `invite` | people the owner chose. The list is never published: the app that guards the ballot keeps it. |

Anyone can write any record to their own repo, so for public answers, access is enforced by counting: apps ignore responses from people who weren't allowed to answer. For private answers, the ballot space enforces it (below).

### Opening and closing

- `opensAt` and `closesAt` bound when responses count. Apps judge by when they first saw a response, not by its `createdAt`, which the respondent's app sets.
- `maxResponses` closes the survey once that many complete responses have counted.
- The owner, or the group's admins for a group's survey, may close it early. Apps that count a survey honour its owner's close.

## Who can see the answers

`settings.privacy` says where answers go:

| `privacy` | Answers live in | Who reads them all |
|---|---|---|
| `public` | each respondent's public repo | anyone |
| `private` | each respondent's repo in the survey's ballot space | the survey's owner, or its group |
| `anonymous` | the app that runs the survey, with no link to the respondent | the owner, without names |

### Private: the ballot space

A [`space.atpoll.ballot`](/lexicons/space.atpoll.ballot/) is an [atproto space](https://atproto.com/guides/spaces) holding one survey's private answers. Its authority is the survey's owner, or the group the survey belongs to, and `settings.ballot` names it.

Respondents may **write** to it but not **read** it, so nobody sees anyone else's answers. A space policy can say exactly that:

- **`com.atproto.managedspace.policy`** (recommended): the space asks the app that runs the survey, at each read and write. The app answers `write` for people allowed to answer, while the survey is open, and `read` only for the owner and the app itself.
- **`com.atproto.memberspace.policy`** with `publicWrite`: anyone may write, and only listed members read. Suits a private survey open to anyone.
- **`com.atproto.memberspace.policy`** with a member list: each person allowed to answer is listed with `write` but not `read`.

Each respondent's answers stay in their own repo, on their own PDS. The respondent's app writes the response into the space under the key `self`.

<div class="note">

**Private isn't anonymous.** Spaces control who can read; they don't encrypt. The owner, and the apps they trust, can see who gave each answer. Never call a private survey anonymous.

</div>

### Anonymous

atproto has no anonymous records, so anonymous answers leave the protocol:

1. The respondent's app sends the answers to the app running the survey, proving who they are with service auth.
2. That app checks they may answer, keeps the answers with no link to them, and keeps only a salted hash of their DID to stop a second answer.
3. The respondent's repo may hold a response with no answers, as their own receipt.

The app running the survey knows who took part, but not who gave which answer. Say exactly that in the UI.

## Results

### What counts

For each person, the latest valid `complete` response that arrived while the survey was open, from someone allowed to answer.

### Counting

- **Choice:** votes per option.
- **Ranking:** first preferences per option, and a winner by the question's `tally`:
  - `irv` (instant runoff): drop the option with the fewest first preferences, move its votes to each voter's next choice, and repeat until one option has more than half of the remaining votes. Ties drop the option listed later in the question.
  - `borda`: with *n* options, a first choice scores *n − 1*, a second *n − 2*, and so on. Unranked options score 0. The highest total wins.
  - `average`: the mean position each option was given by the people who ranked it. The lowest wins.
- **Scale:** answers per value.
- **Matrix:** answers per row and column.
- **Text, number, date, upload:** how many answered. Their content is the owner's to read, not to publish as counts.

### Who sees the counts

`settings.resultsShown` says when apps show counts: `always`, `afterAnswer` (to people who answered), `afterClose`, or `ownerOnly`.

For **public** answers, this is a courtesy, not a lock: anyone can count public records. Apps should say so when a survey is public and `ownerOnly`.

### The results record

The owner may publish [`space.atpoll.results`](/lexicons/space.atpoll.results/) under the survey's own key, so any app can show the outcome without counting. It holds counts only, never written answers or names. `final: true` means the survey has closed and the counts won't change. When results are only for respondents or members, the record goes in the ballot space.

## Groups

`group` names the [Atmosphere group](https://github.com/bluesky-social/group-host) a survey belongs to.

- It's the group's survey: the group's admins may close or remove it, and it stays with the group if its author leaves.
- For a private survey, the group is the ballot space's authority.
- In a group whose content is members-only, the survey record itself lives in that group's members-only space, as the app that runs the group arranges. People outside the group can't see what it asks.

## Linking to a survey

A web page that shows a survey names it in its `<head>`, so other apps can show the survey itself instead of a plain link:

```html
<link rel="space.atpoll.survey" href="at://did:plc:…/space.atpoll.survey/3lxyz…">
```

An app that finds a link to such a page may show the survey in place of a link card:

- **Public access:** show the survey, and let signed-in people answer.
- **Group or invite:** show it to people who may answer. To anyone else, show a short closed state, such as a lock and "Only invited people can answer". Never show the questions to them.
- **Gone:** a short "This poll is no longer available".

## How the standard changes

Once published, lexicons change only by adding: new optional fields, new known values, new types in open unions. Nothing is renamed, removed, retyped or tightened. Apps ignore fields and values they don't know.
