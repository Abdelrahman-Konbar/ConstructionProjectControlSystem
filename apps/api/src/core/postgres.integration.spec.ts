import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ApprovalDecision, PrismaClient, SystemRole } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { CoreService } from './core.service'
import { ProcurementService } from '../procurement/procurement.service'
import { OperationsService } from '../operations/operations.service'

// An explicit opt-in and a fixed loopback-only URL ensure this suite cannot target Neon.
const url = 'postgresql://masar_test:masar_local_test_only@127.0.0.1:55439/masar_integration_test?schema=public'
const enabled = process.env.MASAR_LOCAL_INTEGRATION_TEST === '1'
describe.skipIf(!enabled)('isolated PostgreSQL integration', () => {
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const tag = randomUUID()
  const actor = { id: randomUUID(), companyId: randomUUID(), role: SystemRole.PROJECT_MANAGER, email: `${tag}@example.test` }
  const projectId = randomUUID()
  const foreignProjectId = randomUUID()
  const requestId = randomUUID()
  const core = new CoreService(prisma as never, {} as never)
  const procurement = new ProcurementService(prisma as never, {} as never)
  const operations = new OperationsService(prisma as never, {} as never)

  beforeAll(async () => {
    const database = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`
    if (database[0]?.name !== 'masar_integration_test') throw new Error('Refusing non-test database')
    await prisma.company.create({ data: { id: actor.companyId, name: 'Integration test', slug: tag } })
    await prisma.user.create({ data: { id: actor.id, name: 'Test', email: actor.email, passwordHash: 'test-only' } })
    await prisma.project.create({ data: { id: projectId, companyId: actor.companyId, code: 'assigned', name: 'Assigned' } })
    await prisma.project.create({ data: { id: foreignProjectId, companyId: actor.companyId, code: 'unassigned', name: 'Unassigned' } })
    await prisma.projectMember.create({ data: { projectId, userId: actor.id, role: 'PROJECT_MANAGER' } })
    await prisma.materialRequest.create({ data: { id: requestId, companyId: actor.companyId, projectId, requestNumber: `MR-${tag}`, requestedById: actor.id } })
  })
  afterAll(async () => { await prisma.$disconnect() })

  it('enforces assigned project scope', async () => {
    await expect(core.boq(actor, foreignProjectId, { page: 1, limit: 10 })).rejects.toThrow('Project not found')
    await expect(core.boq({ ...actor, companyId: randomUUID() }, projectId, { page: 1, limit: 10 })).rejects.toThrow('Project not found')
  })
  it('search returns only records from the current tenant and assigned projects', async () => {
    const foreignCompany = randomUUID()
    await prisma.company.create({ data: { id: foreignCompany, name: 'Isolated search test', slug: `foreign-${tag}` } })
    const foreignTenantProject = await prisma.project.create({ data: { companyId: foreignCompany, name: `scope ${tag}`, code: `foreign-${tag}` } })
    await prisma.materialRequest.create({ data: { companyId: actor.companyId, projectId: foreignProjectId, requestNumber: `MR-hidden-${tag}`, purpose: `scope ${tag}`, requestedById: actor.id } })
    await prisma.materialRequest.create({ data: { companyId: foreignCompany, projectId: foreignTenantProject.id, requestNumber: `MR-foreign-${tag}`, purpose: `scope ${tag}`, requestedById: actor.id } })
    await prisma.materialRequest.update({ where: { id: requestId }, data: { purpose: `scope ${tag}` } })
    const result = await core.search(actor, `scope ${tag}`)
    expect(result.projects).toHaveLength(0)
    expect(result.requests.map((entry) => entry.id)).toEqual([requestId])
    const admin = await core.search({ ...actor, role: SystemRole.ADMIN }, `scope ${tag}`)
    expect(admin.requests).toHaveLength(2)
    expect(admin.requests.every((entry) => entry.projectId !== foreignTenantProject.id)).toBe(true)
  })
  it('rejects an unauthorized quote role', async () => {
    await expect(procurement.createQuote({ ...actor, role: SystemRole.SITE_ENGINEER }, randomUUID(), {} as never)).rejects.toThrow('not permitted')
  })
  it('permits only one concurrent submission and one concurrent decision', async () => {
    const submissions = await Promise.allSettled([core.submitMaterialRequest(actor, requestId), core.submitMaterialRequest(actor, requestId)])
    expect(submissions.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    const approvals = await prisma.approvalInstance.findMany({ where: { entityId: requestId } })
    expect(approvals).toHaveLength(1)
    const decisions = await Promise.allSettled([core.decision(actor, approvals[0].id, { decision: ApprovalDecision.APPROVE }), core.decision(actor, approvals[0].id, { decision: ApprovalDecision.APPROVE })])
    expect(decisions.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(await prisma.approvalAction.count({ where: { instanceId: approvals[0].id } })).toBe(1)
  })
  it('allows only one simultaneous RFQ award', async () => {
    const supplierId = randomUUID()
    const rfq = await prisma.rfq.create({ data: { companyId: actor.companyId, projectId, rfqNumber: `RFQ-${tag}`, title: 'Test', createdById: actor.id, status: 'QUOTES_RECEIVED' } })
    const quote = await prisma.supplierQuote.create({ data: { companyId: actor.companyId, projectId, rfqId: rfq.id, supplierId, quoteNumber: `Q-${tag}`, quoteDate: new Date(), subtotal: 100, totalAmount: 100, status: 'SUBMITTED' } })
    const results = await Promise.allSettled([procurement.award(actor, rfq.id, { quoteId: quote.id }), procurement.award(actor, rfq.id, { quoteId: quote.id })])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(await prisma.auditEvent.count({ where: { entityId: rfq.id, action: 'RFQ_AWARDED' } })).toBe(1)
  })
  it('rolls back RFQ creation when an invited supplier is outside the tenant', async () => {
    const before = await prisma.rfq.count({ where: { companyId: actor.companyId } })
    await expect(procurement.createRfq(actor, projectId, { title: 'Rollback test', items: [{ description: 'Item', unit: 'ea', quantity: 1 }], supplierIds: [randomUUID()] } as never)).rejects.toThrow('Supplier not found')
    expect(await prisma.rfq.count({ where: { companyId: actor.companyId } })).toBe(before)
  })
  it('keeps approval steps isolated across threshold bands and prevents concurrent PO submission', async () => {
    const makeOrder = (suffix: string, amount: number) => prisma.purchaseOrder.create({ data: { companyId: actor.companyId, projectId, poNumber: `POL-${suffix}-${tag}`, supplierId: randomUUID(), createdById: actor.id, subtotal: amount, totalAmount: amount } })
    const low = await makeOrder('low', 1000)
    const high = await makeOrder('high', 150000)
    const submitted = await Promise.allSettled([procurement.submitPurchaseOrder(actor, low.id), procurement.submitPurchaseOrder(actor, low.id)])
    expect(submitted.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    await procurement.submitPurchaseOrder(actor, high.id)
    const lowApproval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityId: low.id } })
    const highApproval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityId: high.id } })
    expect(lowApproval.workflowId).not.toBe(highApproval.workflowId)
    expect(await prisma.approvalStep.count({ where: { workflowId: lowApproval.workflowId } })).toBe(1)
    expect(await prisma.approvalStep.count({ where: { workflowId: highApproval.workflowId } })).toBe(3)
    await core.decision(actor, lowApproval.id, { decision: ApprovalDecision.APPROVE })
    expect((await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: low.id } })).status).toBe('APPROVED')
  })
  it('serializes concurrent receipts and reconciles accepted quantities across views', async () => {
    const code = await prisma.costCode.create({ data: { companyId: actor.companyId, projectId, code: 'TEST', name: 'Test' } })
    const budget = await prisma.budget.create({ data: { companyId: actor.companyId, projectId, name: 'Test', status: 'ACTIVE' } })
    await prisma.budgetLine.create({ data: { companyId: actor.companyId, projectId, budgetId: budget.id, costCodeId: code.id, original: 1000, revised: 1000 } })
    const po = await prisma.purchaseOrder.create({ data: { companyId: actor.companyId, projectId, poNumber: `PO-${tag}`, supplierId: randomUUID(), createdById: actor.id, status: 'ISSUED', subtotal: 100, totalAmount: 100 } })
    const line = await prisma.purchaseOrderItem.create({ data: { purchaseOrderId: po.id, description: 'Test', unit: 'ea', quantity: 10, orderedQuantity: 10, unitRate: 10, lineTotal: 100, costCodeId: code.id } })
    const receiver = { ...actor, role: SystemRole.SITE_ENGINEER }
    const payload = { items: [{ purchaseOrderItemId: line.id, receivedQuantity: 6, acceptedQuantity: 6, rejectedQuantity: 0 }] }
    const results = await Promise.allSettled([procurement.createReceipt(receiver, po.id, payload), procurement.createReceipt(receiver, po.id, payload)])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    await procurement.createReceipt(receiver, po.id, { items: [{ purchaseOrderItemId: line.id, receivedQuantity: 4, acceptedQuantity: 4, rejectedQuantity: 0 }] })
    expect((await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: po.id } })).status).toBe('RECEIVED')
    const cost = await core.budget(actor, projectId)
    const dashboard = await core.dashboard(actor)
    const report = await operations.report(actor)
    expect(cost.summary.actual).toBe(100)
    expect(dashboard.actual).toBe(100)
    expect(report.budget.actual).toBe(100)
    expect(cost.summary.committed).toBe(dashboard.committed)
    expect(report.budget.committed).toBe(dashboard.committed)
  })
})
