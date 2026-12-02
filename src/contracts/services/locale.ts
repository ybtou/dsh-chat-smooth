/** The `locale` service: a namespace's translate seat, and its raw resolver. */
export interface HostLocaleService {
  bind(namespace: string): HostText
  /** Current locale snapshot, carrying the active language code. */
  getSnapshot?(): { active?: string } | null | undefined
  /** Listen to a language switch; the function it returns stops listening. */
  subscribe?(listener: () => void): () => void
  resolveText?(value: unknown, params?: Record<string, string | number>): unknown
}

/** A host locale namespace's translate seat (`locale.bind(namespace)`). */
export type HostText = (key: string, params?: Record<string, string | number>) => string