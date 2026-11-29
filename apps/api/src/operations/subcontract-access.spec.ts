import { describe, expect, it, vi } from 'vitest'
import { SystemRole } from '@prisma/client'
import { OperationsService } from './operations.service'

describe('subcontract progress project authorization', () => {
  it('rejects a same-company subcontract in an unassigned project before writing', async () => {
    const create = vi.fn()
    const service = new OperationsService({ subcontract: { findFirst: vi.fn().mockResolvedValue({ projectId: 'unassigned', retentionPercentage: 0 }) }, project: { findFirst: vi.fn().mockResolvedValue(null) }, subcontractProgress: { create } } as never, {} as never)
    await expect(service.subcontractProgress({ id: 'user', companyId: 'company', role: SystemRole.SITE_ENGINEER, email: 'site@example.test' }, 'contract', { progressPercent: 10, completedValue: 100, certifiedValue: 100 })).rejects.toThrow('Project not found')
    expect(create).not.toHaveBeenCalled()
  })
})
