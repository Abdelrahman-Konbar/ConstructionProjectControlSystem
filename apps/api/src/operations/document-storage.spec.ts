import { afterEach, describe, expect, it, vi } from 'vitest'
import { DocumentStorageService } from './document-storage.service'

describe('document storage on Vercel', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('rejects uploads instead of reporting success with ephemeral storage', async () => {
    vi.stubEnv('VERCEL', '1')
    const storage = new DocumentStorageService()
    await expect(storage.store('company', 'document.txt', Buffer.from('data')))
      .rejects.toMatchObject({ status: 503 })
  })
})
