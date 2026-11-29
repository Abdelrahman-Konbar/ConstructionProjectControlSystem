import { describe, expect, it, vi } from 'vitest'
import { Prisma } from '@prisma/client'
import { currentBudgetTotal } from './current-budget'

describe('current budget total', () => {
  it('counts only the latest revision per project and adds decimal values exactly', async () => {
    const findMany = vi.fn().mockResolvedValue([{ revised: new Prisma.Decimal('0.1') }, { revised: new Prisma.Decimal('0.2') }])
    const prisma = { budget: { findMany: vi.fn().mockResolvedValue([{ id: 'new', projectId: 'p1' }, { id: 'old', projectId: 'p1' }, { id: 'other', projectId: 'p2' }]) }, budgetLine: { findMany } }
    const result = await currentBudgetTotal(prisma as never, 'company', ['p1', 'p2'])
    expect(result.toString()).toBe('0.3')
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { companyId: 'company', projectId: { in: ['p1', 'p2'] }, budgetId: { in: ['new', 'other'] } } }))
  })
})
