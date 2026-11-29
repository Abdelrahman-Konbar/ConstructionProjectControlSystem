import { describe, expect, it, vi } from 'vitest'
import { SystemRole } from '@prisma/client'
import { OperationsService } from './operations.service'

describe('document list authorization', () => {
  it('restricts non-admin company-wide lists to company documents and assigned projects', async () => {
    const findMany = vi.fn().mockResolvedValue([])
    const service = new OperationsService({ document: { findMany } } as never, {} as never)
    await service.documents({ id: 'user-1', companyId: 'company-1', role: SystemRole.SITE_ENGINEER, email: 'test@example.test' })
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { companyId: 'company-1', OR: [{ projectId: null }, { project: { members: { some: { userId: 'user-1' } } } }] } }))
  })

  it('allows company administrators to list company-wide documents', async () => {
    const findMany = vi.fn().mockResolvedValue([])
    const service = new OperationsService({ document: { findMany } } as never, {} as never)
    await service.documents({ id: 'admin-1', companyId: 'company-1', role: SystemRole.ADMIN, email: 'admin@example.test' })
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { companyId: 'company-1' } }))
  })
})
