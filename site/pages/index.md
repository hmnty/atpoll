---
path: /
title: atpoll
description: An open standard for polls and surveys on atproto, from a one-question poll to a multi-page survey, with answers that belong to the people who give them.
---

# Polls and surveys for atproto

<p class="lead">atpoll is an open standard for asking questions on atproto, from a one-question poll to a multi-page survey with branching, photos and video. Any app can create, show and answer them.</p>

<div class="note">

**Status: draft.** The lexicons aren't published to the network yet and may still change.

</div>

## What it's built on

- **Answers belong to the people who give them.** Each answer is a record in the respondent's own repo, on their own PDS. Deleting it withdraws it.
- **Private answers use atproto spaces.** Respondents can write their answers into a survey's ballot space but can't read anyone else's. Only the survey's owner, or the group it belongs to, reads them all.
- **One format from polls to surveys.** A poll is a survey with one question, so every app that shows polls can read surveys, and the other way round.
- **Open to extension.** Question types and media are open unions. An app can add its own type, and an app that doesn't know it still shows the question.

## The records

| Record | Lives in | What |
|---|---|---|
| [`space.atpoll.survey`](/lexicons/space.atpoll.survey/) | the owner's repo | Pages, questions, media, logic and settings |
| [`space.atpoll.response`](/lexicons/space.atpoll.response/) | the respondent's repo | Their answers: one record per survey, saved as they go |
| [`space.atpoll.results`](/lexicons/space.atpoll.results/) | the owner's repo | The counts, so any app can show the outcome |
| [`space.atpoll.ballot`](/lexicons/space.atpoll.ballot/) | a space | Where private answers go |
| [`space.atpoll.defs`](/lexicons/space.atpoll.defs/) | | Question types, answers, media and branching |

## Who can answer, and who can see the answers

**Who can answer:** anyone, the members of a group, or people the owner chooses.

**Who can see the answers:**

- **Public:** answers are public records, and anyone can count them.
- **Private:** answers go in the survey's ballot space. The owner sees them all, and respondents see only their own. Spaces control access but don't encrypt, and the owner can see who gave each answer.
- **Anonymous:** the app's engine keeps the answers with no link to who gave them.

## Question types

Single and multiple choice, image choice, yes or no, dropdown, ranking (with instant-runoff or Borda counts), rating and scales (Likert, NPS, stars, sliders), grids, short and long text, numbers, dates, photo and video uploads, and consent statements.

## Next

- [The standard](/standard/): how surveys, responses, privacy and counting work.
- [The lexicons](/lexicons/): every field, generated from the lexicon files.
- [Implementing it](/implementing/): what an app needs to create, show and answer surveys.
- [The source on GitHub](https://github.com/hmnty/atpoll), MIT licensed. [Zeens](https://zeens.app) is the first app to implement it.
