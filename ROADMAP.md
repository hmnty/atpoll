# Roadmap

The engine and its console come first. Every feature is built here, as
packages and as a screen in the console, and apps (Zeens first) use the
same components, so they do the same things the same way.

The console is a SvelteKit app in this repo, run locally against a local
database. It isn't hosted anywhere: it's where the components are built and
tried, and the reference for an app building them in.

## 1. Shared building blocks

- **A simple poll** (`@atpoll/lexicons`): one question, its answers, who
  can vote, when results show, when it ends. `simplePoll(input)` makes the
  survey record and `simplePollProblem(input)` says why an input can't be
  one. An app may set tighter limits; the standard's own limits always
  apply.
- **Postgres storage** (`postgresStore`, `ensureTables`): a `Store` on
  Postgres. It works with any `pg`-compatible pool, and with PGlite for
  tests and the console.
- **Storage across a network** (`remoteStore`, `runStoreOp`): for an app
  whose database is on another machine than its engine, as Zeens' is.

## 2. The poll editor (`@atpoll/svelte`)

- **`PollEditor`:** the question, two to six answers, "more than one" as a
  switch, and pills for each setting:
  - who can vote: Everyone, or Chosen people (an app may add its own
    choice, e.g. a group's members);
  - results: After voting, Always, When it ends;
  - ends: 1 day, 3 days, 1 week, No end.
- **`PeoplePicker`:** add people by handle, with suggestions from the app
  (Bluesky's typeahead in the console, a group's members first in Zeens).
- **`Pills`:** the single-choice pill row both use.

## 3. The console (`apps/console`)

- Sign in with atproto (a loopback OAuth client, for local use).
- **My polls:** the polls you made, open and ended.
- **New poll:** the editor, writing the survey to your repo.
- **A poll's page:** the poll card, results, its link, close it, and who
  can vote (edit the chosen people while it's open).

## 4. Private ballots

Needs the lexicons published from the `atpoll.space` account first.

- **Chosen people vote by private ballot:** answers go to the poll's ballot
  space, with the poll's owner (or, in an app with groups, the group) as
  authority. Nobody else on the list reads anyone's answer. The list stays
  private.
- **The locked notice** for everyone else.

## 5. Later

- **Audiences:** saved, reusable sets of people, managed in the console.
- **Results:** the responses table, one response, filter, CSV and JSON
  export.
- **The builder:** multi-page surveys, more question types, logic.
