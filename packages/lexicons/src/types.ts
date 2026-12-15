// The space.atpoll.* records, as TypeScript. The JSON in lexicons/ is the source
// of truth; these follow it field for field.

export const NSID = {
  survey: 'space.atpoll.survey',
  response: 'space.atpoll.response',
  results: 'space.atpoll.results',
  ballot: 'space.atpoll.ballot',
  defs: 'space.atpoll.defs',
} as const

/** A `$type` in space.atpoll.defs, e.g. `defs('choice')` is `space.atpoll.defs#choice`. */
export const defs = <T extends string>(name: T) => `space.atpoll.defs#${name}` as const

export type StrongRef = { uri: string; cid: string }
export type Blob = { $type?: 'blob'; ref: unknown; mimeType: string; size: number }
export type Facet = { index: { byteStart: number; byteEnd: number }; features: unknown[] }

export type AspectRatio = { width: number; height: number }
export type Image = { $type?: ReturnType<typeof defs<'image'>>; image: Blob; alt: string; aspectRatio?: AspectRatio }
export type Video = {
  $type?: ReturnType<typeof defs<'video'>>
  video: Blob
  alt?: string
  captions?: { lang: string; file: Blob }[]
  aspectRatio?: AspectRatio
}
export type External = { $type?: ReturnType<typeof defs<'external'>>; uri: string; title?: string; description?: string; thumb?: Blob }
export type RecordEmbed = { $type?: ReturnType<typeof defs<'recordEmbed'>>; record: StrongRef }
/** Open union: an app may add its own media. */
export type Media = Image | Video | External | RecordEmbed | { $type: string }

export type Option = { id: string; label: string; media?: Media; correct?: boolean }

export type ChoiceInput = {
  $type: ReturnType<typeof defs<'choice'>>
  options: Option[]
  min?: number
  max?: number
  other?: boolean
  shuffle?: boolean
  display?: string
  points?: number
}
export type RankingInput = {
  $type: ReturnType<typeof defs<'ranking'>>
  options: Option[]
  rankAll?: boolean
  tally?: 'irv' | 'borda' | 'average' | (string & {})
  shuffle?: boolean
}
export type ScaleInput = {
  $type: ReturnType<typeof defs<'scale'>>
  min: number
  max: number
  step?: number
  minLabel?: string
  maxLabel?: string
  display?: string
}
export type MatrixInput = { $type: ReturnType<typeof defs<'matrix'>>; rows: Option[]; columns: Option[]; multi?: boolean }
export type TextInput = {
  $type: ReturnType<typeof defs<'text'>>
  long?: boolean
  maxGraphemes?: number
  placeholder?: string
  format?: string
}
export type NumberInput = { $type: ReturnType<typeof defs<'number'>>; minValue?: string; maxValue?: string; unit?: string }
export type DateInput = { $type: ReturnType<typeof defs<'date'>>; mode?: string; range?: boolean }
export type UploadInput = { $type: ReturnType<typeof defs<'upload'>>; accept?: string[]; maxFiles?: number; maxSize?: number }
export type ConsentInput = { $type: ReturnType<typeof defs<'consent'>>; statement: string; facets?: Facet[]; mustAgree?: boolean }
export type KnownInput =
  | ChoiceInput
  | RankingInput
  | ScaleInput
  | MatrixInput
  | TextInput
  | NumberInput
  | DateInput
  | UploadInput
  | ConsentInput
/** Open union: an app may add its own question types. */
export type Input = KnownInput | { $type: string }

export type Condition = {
  all?: Condition[]
  any?: Condition[]
  not?: Condition
  question?: string
  op?: 'answered' | 'equals' | 'includes' | 'lt' | 'gt' | 'between' | (string & {})
  values?: string[]
}
export type Branch = { when: Condition; goto: string }

export type Question = {
  $type: ReturnType<typeof defs<'question'>>
  id: string
  prompt: string
  facets?: Facet[]
  help?: string
  media?: Media[]
  required?: boolean
  visibleIf?: Condition
  input: Input
}
export type Statement = { $type: ReturnType<typeof defs<'statement'>>; text: string; facets?: Facet[] }
export type MediaBlock = { $type: ReturnType<typeof defs<'mediaBlock'>>; media: Media; caption?: string }
export type PageItem = Question | Statement | MediaBlock | { $type: string }

export type Page = { id: string; title?: string; description?: string; items: PageItem[]; next?: Branch[] }

export type Settings = {
  access?: 'public' | 'group' | 'invite' | (string & {})
  privacy?: 'public' | 'private' | 'anonymous' | (string & {})
  resultsShown?: 'always' | 'afterAnswer' | 'afterClose' | 'ownerOnly' | (string & {})
  opensAt?: string
  closesAt?: string
  maxResponses?: number
  allowEdit?: boolean
  allowResume?: boolean
  shuffle?: string
  ballot?: string
}

export type Survey = {
  $type?: typeof NSID.survey
  kind?: 'poll' | 'survey' | 'quiz' | 'form' | (string & {})
  title: string
  description?: string
  facets?: Facet[]
  cover?: Image
  pages: Page[]
  settings?: Settings
  group?: string
  langs?: string[]
  createdAt: string
  updatedAt?: string
}

export type ChoiceAnswer = { $type: ReturnType<typeof defs<'choiceAnswer'>>; choices?: string[]; other?: string }
export type RankingAnswer = { $type: ReturnType<typeof defs<'rankingAnswer'>>; order: string[] }
export type ScaleAnswer = { $type: ReturnType<typeof defs<'scaleAnswer'>>; value: number }
export type MatrixCell = { row: string; columns: string[] }
export type MatrixAnswer = { $type: ReturnType<typeof defs<'matrixAnswer'>>; cells: MatrixCell[] }
export type TextAnswer = { $type: ReturnType<typeof defs<'textAnswer'>>; text: string }
export type NumberAnswer = { $type: ReturnType<typeof defs<'numberAnswer'>>; number: string }
export type DateAnswer = { $type: ReturnType<typeof defs<'dateAnswer'>>; start: string; end?: string }
export type UploadAnswer = { $type: ReturnType<typeof defs<'uploadAnswer'>>; files: Blob[] }
export type ConsentAnswer = { $type: ReturnType<typeof defs<'consentAnswer'>>; agreed: boolean }
export type KnownAnswerValue =
  | ChoiceAnswer
  | RankingAnswer
  | ScaleAnswer
  | MatrixAnswer
  | TextAnswer
  | NumberAnswer
  | DateAnswer
  | UploadAnswer
  | ConsentAnswer
export type AnswerValue = KnownAnswerValue | { $type: string }
export type Answer = { question: string; value: AnswerValue }

export type Response = {
  $type?: typeof NSID.response
  survey: StrongRef
  /** Who answered, when the ballot's authority recorded it for them. */
  respondent?: string
  answers: Answer[]
  status: 'inProgress' | 'complete' | 'disqualified' | (string & {})
  page?: string
  createdAt: string
  updatedAt?: string
}

export type Count = { key: string; count: number }
export type CellCount = { row: string; column: string; count: number }
export type QuestionResult = {
  question: string
  answered: number
  options?: Count[]
  winner?: string
  values?: Count[]
  cells?: CellCount[]
}
export type Results = {
  $type?: typeof NSID.results
  survey: StrongRef
  total: number
  questions: QuestionResult[]
  final?: boolean
  updatedAt: string
}

/** Where a page's branches can send someone, besides a later page. */
export const END = 'end'
export const DISQUALIFY = 'disqualify'

export function isQuestion(item: PageItem): item is Question {
  return item.$type === defs('question')
}

/** The questions of a survey in order, across pages. */
export function questionsOf(survey: Survey): Question[] {
  return survey.pages.flatMap((page) => page.items.filter(isQuestion))
}
