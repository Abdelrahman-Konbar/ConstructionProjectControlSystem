import { describe, expect, it, vi } from 'vitest'
import { ApprovalDecision, SystemRole } from '@prisma/client'
import { CoreService } from './core.service'

const user = { id: 'user', companyId: 'company', email: 'user@example.test', role: SystemRole.ADMIN }

describe('workflow concurrency guards', () => {
  it('rejects a second material-request submission before creating approval history', async () => {
    const tx = { materialRequest: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) }, approvalInstance: { create: vi.fn() } }
    const service = new CoreService({ $transaction: (fn: (tx: unknown) => unknown) => fn(tx) } as never, {} as never)
    vi.spyOn(service, 'materialRequest').mockResolvedValue({ status: 'DRAFT', requestedById: user.id } as never)
    await expect(service.submitMaterialRequest(user, 'request')).rejects.toThrow('Only draft requests')
    expect(tx.approvalInstance.create).not.toHaveBeenCalled()
  })

  it('rejects an approval whose step changed while waiting for the lock', async () => {
    const tx = { $queryRaw: vi.fn(), approvalInstance: { findFirst: vi.fn().mockResolvedValue({ status: 'PENDING', currentStepId: 'next' }) }, approvalAction: { create: vi.fn() } }
    const service = new CoreService({ approvalInstance: { findFirst: vi.fn().mockResolvedValue({ currentStepId: 'previous' }) }, $transaction: (fn: (tx: unknown) => unknown) => fn(tx) } as never, {} as never)
    await expect(service.decision(user, 'approval', { decision: ApprovalDecision.APPROVE })).rejects.toThrow('step has changed')
    expect(tx.approvalAction.create).not.toHaveBeenCalled()
  })
})
