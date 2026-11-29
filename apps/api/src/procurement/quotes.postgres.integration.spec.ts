import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PrismaClient, SystemRole } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { ProcurementService } from './procurement.service'

const url = 'postgresql://masar_test:masar_local_test_only@127.0.0.1:55439/masar_integration_test?schema=public'
describe.skipIf(process.env.MASAR_LOCAL_INTEGRATION_TEST !== '1')('quote security in isolated PostgreSQL', () => {
  const db = new PrismaClient({ datasources: { db: { url } } })
  const tag = randomUUID()
  const user = { id: randomUUID(), companyId: randomUUID(), email: `${tag}@example.test`, role: SystemRole.PROCUREMENT }
  const projectId = randomUUID(), otherProjectId = randomUUID(), rfqId = randomUUID(), itemId = randomUUID(), supplierId = randomUUID(), secondSupplierId = randomUUID()
  const service = new ProcurementService(db as never, {} as never)
  const payload = { supplierId, quoteNumber: `QUOTE-${tag}`, taxRate: 15, items: [{ rfqItemId: itemId, quantity: 3, unitRate: 0.1 }] }
  let quoteId: string
  beforeAll(async () => {
    const [database] = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`
    if (database.name !== 'masar_integration_test') throw new Error('Refusing non-test database')
    await db.company.create({ data: { id: user.companyId, name: 'Test', slug: tag } })
    await db.user.create({ data: { id: user.id, email: user.email, name: 'Test', passwordHash: 'test' } })
    await db.project.createMany({ data: [{ id: projectId, companyId: user.companyId, name: 'Assigned', code: 'P1' }, { id: otherProjectId, companyId: user.companyId, name: 'Other', code: 'P2' }] })
    await db.projectMember.create({ data: { projectId, userId: user.id, role: 'PROCUREMENT' } })
    await db.supplier.createMany({ data: [{ id: supplierId, companyId: user.companyId, code: 'S1', name: 'S1' }, { id: secondSupplierId, companyId: user.companyId, code: 'S2', name: 'S2' }] })
    await db.rfq.create({ data: { id: rfqId, companyId: user.companyId, projectId, title: 'Test', rfqNumber: `RFQ-${tag}`, createdById: user.id, status: 'OPEN' } })
    await db.rfqItem.create({ data: { id: itemId, rfqId, description: 'Item', unit: 'ea', quantity: 3 } })
    await db.rfqSupplier.createMany({ data: [{ rfqId, supplierId }, { rfqId, supplierId: secondSupplierId }] })
  })
  afterAll(async () => { await db.$disconnect() })

  it('rejects forbidden roles, foreign tenants, unassigned projects and uninvited suppliers', async () => {
    await expect(service.createQuote({ ...user, role: SystemRole.SITE_ENGINEER }, rfqId, payload)).rejects.toThrow('not permitted')
    await expect(service.createQuote({ ...user, companyId: randomUUID() }, rfqId, payload)).rejects.toThrow('RFQ not found')
    const unassigned = await db.rfq.create({ data: { companyId: user.companyId, projectId: otherProjectId, title: 'Other', rfqNumber: `OTHER-${tag}`, createdById: user.id, status: 'OPEN' } })
    await expect(service.createQuote(user, unassigned.id, payload)).rejects.toThrow('Project not found')
    await expect(service.createQuote(user, rfqId, { ...payload, supplierId: randomUUID() })).rejects.toThrow('not invited')
  })
  it('creates an authorized quote with decimal totals and audit history', async () => {
    const quote = await service.createQuote(user, rfqId, payload)
    quoteId = quote.id
    expect(quote.subtotal).toBe('0.3')
    expect(quote.taxAmount).toBe('0.05')
    expect(quote.totalAmount).toBe('0.35')
    expect(await db.auditEvent.count({ where: { entityId: quoteId, action: 'QUOTE_CREATED' } })).toBe(1)
  })
  it('rejects a duplicate supplier quote and duplicate or foreign RFQ lines', async () => {
    await expect(service.createQuote(user, rfqId, payload)).rejects.toThrow('already has a quote')
    await expect(service.createQuote(user, rfqId, { ...payload, supplierId: secondSupplierId, items: [{ ...payload.items[0], rfqItemId: randomUUID() }] })).rejects.toThrow('must match')
  })
  it('rolls back all side effects on a database uniqueness failure', async () => {
    await expect(service.createQuote(user, rfqId, { ...payload, supplierId: secondSupplierId })).rejects.toThrow()
    expect(await db.supplierQuote.count({ where: { rfqId, supplierId: secondSupplierId } })).toBe(0)
    expect((await db.rfqSupplier.findUniqueOrThrow({ where: { rfqId_supplierId: { rfqId, supplierId: secondSupplierId } } })).invitationStatus).toBe('INVITED')
  })
  it('accepts only one of two simultaneous supplier submissions', async () => {
    const other = { ...payload, supplierId: secondSupplierId, quoteNumber: `SECOND-${tag}` }
    const results = await Promise.allSettled([service.createQuote(user, rfqId, other), service.createQuote(user, rfqId, other)])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(await db.supplierQuote.count({ where: { rfqId, supplierId: secondSupplierId } })).toBe(1)
  })
  it('accepts one concurrent edit, rejects a stale edit, and preserves tax', async () => {
    const before = await db.supplierQuote.findUniqueOrThrow({ where: { id: quoteId } })
    const change = { expectedUpdatedAt: before.updatedAt.toISOString(), notes: 'First' }
    const results = await Promise.allSettled([service.updateQuote(user, quoteId, change), service.updateQuote(user, quoteId, { ...change, notes: 'Second' })])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    const after = await db.supplierQuote.findUniqueOrThrow({ where: { id: quoteId } })
    expect(['First', 'Second']).toContain(after.notes)
    expect(after.taxAmount.toString()).toBe('0.05')
    expect(await db.auditEvent.count({ where: { entityId: quoteId, action: 'QUOTE_UPDATED' } })).toBe(1)
  })
  it('persists an authorized item and tax update using decimal rounding', async () => {
    const before = await db.supplierQuote.findUniqueOrThrow({ where: { id: quoteId } })
    await service.updateQuote(user, quoteId, { expectedUpdatedAt: before.updatedAt.toISOString(), taxRate: 15, items: [{ rfqItemId: itemId, quantity: 3, unitRate: 0.2 }] })
    const after = await db.supplierQuote.findUniqueOrThrow({ where: { id: quoteId } })
    expect(after.subtotal.toString()).toBe('0.6')
    expect(after.taxAmount.toString()).toBe('0.09')
    expect(after.totalAmount.toString()).toBe('0.69')
    expect((await db.supplierQuoteItem.findFirstOrThrow({ where: { supplierQuoteId: quoteId } })).lineTotal.toString()).toBe('0.6')
  })
  it('rejects quote writes after award', async () => {
    const quote = await db.supplierQuote.findUniqueOrThrow({ where: { id: quoteId } })
    await service.award(user, rfqId, { quoteId })
    await expect(service.updateQuote(user, quoteId, { expectedUpdatedAt: quote.updatedAt.toISOString(), notes: 'forbidden' })).rejects.toThrow('not open')
    await expect(service.createQuote(user, rfqId, { ...payload, supplierId: secondSupplierId })).rejects.toThrow('open for quotes')
  })
})
