import { describe, expect, it, vi } from 'vitest'
import { RfqStatus, SystemRole } from '@prisma/client'
import { ProcurementService } from './procurement.service'

const actor = { id: 'user', companyId: 'company', email: 'a@example.test', role: SystemRole.PROCUREMENT }

describe('procurement workflow security', () => {
  it('rejects quote creation and editing by a site engineer before database access', async () => {
    const service = new ProcurementService({} as never, {} as never)
    const user = { ...actor, role: SystemRole.SITE_ENGINEER }
    await expect(service.createQuote(user, 'rfq', {} as never)).rejects.toThrow('not permitted')
    await expect(service.updateQuote(user, 'quote', {} as never)).rejects.toThrow('not permitted')
  })

  it('rejects issuing an RFQ with no invited supplier', async () => {
    const service = new ProcurementService({} as never, {} as never)
    vi.spyOn(service, 'rfq').mockResolvedValue({ status: RfqStatus.DRAFT, items: [{}], invitations: [] } as never)
    await expect(service.issueRfq(actor, 'rfq')).rejects.toThrow('items and invited suppliers')
  })

  it('rejects a repeated award and does not write an approval or audit event', async () => {
    const tx = { supplierQuote: { findFirst: vi.fn().mockResolvedValue({ id: 'q', supplierId: 's' }), updateMany: vi.fn() }, rfq: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) }, auditEvent: { create: vi.fn() } }
    const service = new ProcurementService({ $transaction: (fn: (value: typeof tx) => unknown) => fn(tx) } as never, {} as never)
    vi.spyOn(service, 'rfq').mockResolvedValue({ id: 'rfq' } as never)
    await expect(service.award(actor, 'rfq', { quoteId: 'q' })).rejects.toThrow('current state')
    expect(tx.supplierQuote.updateMany).not.toHaveBeenCalled()
    expect(tx.auditEvent.create).not.toHaveBeenCalled()
  })
})
