/**
 * The engine's host access surface, kept as one import path for every feature:
 * element seats (./host-seats), chat readings (./host-chat), service accessors
 * (./host-services), with the shared shapes in ./host-types.
 */
export type { HostContext, HostFiber, HostText } from './host-types'
export * from './host-seats'
export * from './host-services'
export * from './host-chat'
