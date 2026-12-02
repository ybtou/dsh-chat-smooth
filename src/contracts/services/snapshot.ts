/** A host value that publishes snapshots and changes: sessions, projections, chat. */
export interface HostSnapshotSource<Snapshot> {
  getSnapshot(): Snapshot
  subscribe(listener: () => void): () => void
}

/** One step of a stream: the frame, whether the stream ended, and the frame's own acknowledgement. */
export interface HostStreamStep<Frame> {
  done?: boolean
  value: { value: Frame, accept?(): void }
}