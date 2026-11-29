import { afterEach, describe, expect, it, vi } from 'vitest'
import { get, put } from '@vercel/blob'
import { DocumentStorageService } from './document-storage.service'

vi.mock('@vercel/blob', () => ({ get: vi.fn(), put: vi.fn() }))

describe('document storage on Vercel', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks() })

  it('rejects uploads instead of reporting success with ephemeral storage', async () => {
    vi.stubEnv('VERCEL', '1')
    const storage = new DocumentStorageService()
    await expect(storage.store('company', 'document.txt', Buffer.from('data')))
      .rejects.toMatchObject({ status: 503 })
  })

  it('uploads private files and reads only the matching company and project', async () => {
    vi.stubEnv('VERCEL', '1')
    vi.stubEnv('DOCUMENT_STORAGE_PROVIDER', 'blob')
    vi.mocked(put).mockResolvedValue({} as Awaited<ReturnType<typeof put>>)
    const bytes = Buffer.from('synthetic document')
    const storage = new DocumentStorageService()
    const uploaded = await storage.store('company-a', 'plan.txt', bytes, 'project-a')
    expect(uploaded.storageKey).toMatch(/^blob:company-a\/project-a\//)
    expect(put).toHaveBeenCalledWith(expect.any(String), bytes, expect.objectContaining({ access: 'private' }))
    await expect(storage.read(uploaded.storageKey, 'company-b', 'project-a')).rejects.toMatchObject({ status: 404 })
    await expect(storage.read(uploaded.storageKey, 'company-a', 'project-b')).rejects.toMatchObject({ status: 404 })
    expect(get).not.toHaveBeenCalled()
    vi.mocked(get).mockResolvedValue({ statusCode: 200, stream: new Response(bytes).body! } as Awaited<ReturnType<typeof get>>)
    await expect(storage.read(uploaded.storageKey, 'company-a', 'project-a')).resolves.toEqual(bytes)
    expect(get).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ access: 'private' }))
  })

  it('rejects oversized or disguised files before contacting storage', async () => {
    vi.stubEnv('DOCUMENT_STORAGE_PROVIDER', 'blob')
    const storage = new DocumentStorageService()
    await expect(storage.store('company', 'payload.pdf', Buffer.from('not a PDF'))).rejects.toMatchObject({ status: 400 })
    await expect(storage.store('company', 'large.txt', Buffer.alloc(4 * 1024 * 1024 + 1, 1))).rejects.toMatchObject({ status: 400 })
    expect(put).not.toHaveBeenCalled()
  })
})
