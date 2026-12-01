import { describe, expect, it, vi } from 'vitest'
import { SystemRole } from '@prisma/client'
import { CoreService } from './core.service'

describe('global search', () => {
  it('scopes requests and projects to the company and assigned projects', async () => {
    const projectFind = vi.fn().mockResolvedValueOnce([{ id: 'allowed', name: 'Allowed' }]).mockResolvedValueOnce([{ id: 'allowed', name: 'Allowed', code: 'A' }])
    const requestFind = vi.fn().mockResolvedValue([{ id: 'r', projectId: 'allowed', requestNumber: 'MR-1', purpose: 'Concrete' }])
    const service = new CoreService({ project: { findMany: projectFind }, materialRequest: { findMany: requestFind } } as never, {} as never)
    const result = await service.search({ id: 'u', companyId: 'c', email: 'test@example.test', role: SystemRole.PROJECT_MANAGER }, 'concrete')
    expect(projectFind.mock.calls[0][0].where).toEqual({ companyId: 'c', members: { some: { userId: 'u' } } })
    expect(requestFind.mock.calls[0][0].where).toMatchObject({ companyId: 'c', projectId: { in: ['allowed'] } })
    expect(result.requests[0].project.name).toBe('Allowed')
  })
  it('does not query or return records for very short search terms', async () => {
    const projectFind = vi.fn()
    const service = new CoreService({ project: { findMany: projectFind } } as never, {} as never)
    expect(await service.search({ id: 'u', companyId: 'c', email: 'test@example.test', role: SystemRole.ADMIN }, 'a')).toEqual({ projects: [], requests: [] })
    expect(projectFind).not.toHaveBeenCalled()
  })
})
