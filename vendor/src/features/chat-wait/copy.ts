import COPY from './chat-wait.copy.json'
import { createCopy, featureCopy } from '../../core/i18n'
import type { CopyParams } from '../../core/i18n'

export const copy = createCopy(COPY)

export function copyState(key: string, params?: CopyParams) {
  return featureCopy(COPY, key, params)
}
