/** Conversation input is keyed by this binding context; plugin `HostContext` satisfies it structurally. */
export interface HostServiceLookup {
  get(name: string): any
}