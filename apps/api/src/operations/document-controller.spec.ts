import { describe, expect, it, vi } from 'vitest'
import { OperationsController } from './operations.controller'

describe('document metadata security', () => {
  it('never accepts a client-provided storage key for metadata creation', async () => {
    const createDocument = vi.fn().mockResolvedValue({})
    const controller = new OperationsController({ createDocument } as never, {} as never)
    const user = { id: 'user-a', companyId: 'company-a', role: 'ADMIN' } as never
    await controller.createDocument(user, { name: 'Reference', mimeType: 'text/plain', storageKey: 'blob:company-b/project/private.txt' })
    expect(createDocument).toHaveBeenCalledWith(user, expect.objectContaining({ storageKey: expect.stringMatching(/^company-a\/metadata-only\//) }))
  })
})
