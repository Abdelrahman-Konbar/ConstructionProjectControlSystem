import { describe, expect, it, vi } from 'vitest'
import { SystemRole } from '@prisma/client'
import { CoreService } from './core.service'

describe('approval queue references', () => {
  it('scopes the queue to the member projects and never attaches a request from a different project', async () => {
    const findApprovals = vi.fn().mockResolvedValue([
      { id: 'a', entityType: 'MaterialRequest', entityId: 'request-a', projectId: 'project-a' },
      { id: 'b', entityType: 'MaterialRequest', entityId: 'request-b', projectId: 'project-a' },
    ])
    const findRequests = vi.fn().mockResolvedValue([
      { id: 'request-a', projectId: 'project-a', requestNumber: 'MR-1', purpose: 'Concrete' },
      { id: 'request-b', projectId: 'project-b', requestNumber: 'MR-2', purpose: 'Private' },
    ])
    const prisma = { projectMember: { findMany: vi.fn().mockResolvedValue([{ projectId: 'project-a' }]) }, approvalInstance: { findMany: findApprovals }, materialRequest: { findMany: findRequests } }
    const service = new CoreService(prisma as never, {} as never)
    const rows = await service.approvals({ id: 'user', companyId: 'company', email: 'demo@example.test', role: SystemRole.PROJECT_MANAGER }, { page: 2, limit: 100 })
    expect(findApprovals).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ companyId: 'company', projectId: { in: ['project-a'] } }), skip: 100, take: 100 }))
    expect(findRequests).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ companyId: 'company' }) }))
    expect(rows[0]).toMatchObject({ reference: 'MR-1', title: 'Concrete' })
    expect(rows[1]).toMatchObject({ reference: null, title: null })
  })
})
