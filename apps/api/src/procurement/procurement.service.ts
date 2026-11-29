import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { ExpenseStatus, GoodsReceiptStatus, Prisma, PurchaseOrderStatus, QuoteStatus, RfqStatus, SystemRole } from '@prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { AuditService } from '../common/audit.service'
import type { AuthenticatedUser } from '../common/auth.types'
import type { AwardDto, ExpenseDto, ReceiptDto, QuoteDto, QuotePatchDto, RfqDto, RfqPatchDto, SubcontractorDto } from './dto'
import { approvalRolesForPurchaseOrder, canReceive, type PurchaseOrderApprovalPolicy } from './rules'

const elevated: SystemRole[] = [SystemRole.OWNER_EXECUTIVE, SystemRole.ADMIN]
const procurement: SystemRole[] = [SystemRole.OWNER_EXECUTIVE, SystemRole.ADMIN, SystemRole.PROCUREMENT, SystemRole.PROJECT_MANAGER]
@Injectable()
export class ProcurementService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}
  private serialize(value: any): any { if (!value || typeof value !== 'object') return value; if (value instanceof Prisma.Decimal) return value.toString(); if (value instanceof Date) return value.toISOString(); if (Array.isArray(value)) return value.map((v) => this.serialize(v)); return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, this.serialize(v)])) }
  private async project(user: AuthenticatedUser, id: string) { const project = await this.prisma.project.findFirst({ where: { id, companyId: user.companyId, ...(elevated.includes(user.role) ? {} : { members: { some: { userId: user.id } } }) } }); if (!project) throw new NotFoundException('Project not found'); return project }
  private allow(user: AuthenticatedUser, roles: SystemRole[]) { if (!roles.includes(user.role)) throw new ForbiddenException('Operation is not permitted for this role') }
  private money(value: number) { return new Prisma.Decimal(value) }

  async rfqs(user: AuthenticatedUser, projectId: string, search?: string) { await this.project(user, projectId); const rows = await this.prisma.rfq.findMany({ where: { companyId: user.companyId, projectId, ...(search ? { OR: [{ rfqNumber: { contains: search, mode: 'insensitive' } }, { title: { contains: search, mode: 'insensitive' } }] } : {}) }, orderBy: { createdAt: 'desc' } }); return this.serialize(rows) }
  async rfq(user: AuthenticatedUser, id: string) { const row = await this.prisma.rfq.findFirst({ where: { id, companyId: user.companyId } }); if (!row) throw new NotFoundException('RFQ not found'); await this.project(user, row.projectId); const [items, invitations, quotes] = await Promise.all([this.prisma.rfqItem.findMany({ where: { rfqId: id } }), this.prisma.rfqSupplier.findMany({ where: { rfqId: id } }), this.prisma.supplierQuote.findMany({ where: { rfqId: id } })]); return this.serialize({ ...row, items, invitations, quotes }) }
  async updateRfq(user: AuthenticatedUser, id: string, dto: RfqPatchDto) { const row = await this.rfq(user, id); this.allow(user, procurement); if (row.status !== RfqStatus.DRAFT) throw new ConflictException('Only draft RFQs can be edited'); const updated = await this.prisma.rfq.update({ where: { id }, data: { title: dto.title, description: dto.description, closingDate: dto.closingDate ? new Date(dto.closingDate) : undefined } }); await this.audit.record({ companyId: user.companyId, actorId: user.id, action: 'RFQ_UPDATED', entityType: 'Rfq', entityId: id }); return this.serialize(updated) }
  async createRfq(user: AuthenticatedUser, projectId: string, dto: RfqDto) {
    await this.project(user, projectId)
    this.allow(user, procurement)
    const row = await this.prisma.$transaction(async (tx) => {
      const source = dto.sourceMaterialRequestId ? await tx.materialRequest.findFirst({ where: { id: dto.sourceMaterialRequestId, companyId: user.companyId, projectId, status: 'APPROVED' } }) : null
      if (dto.sourceMaterialRequestId && !source) throw new ConflictException('Approved material request is required')
      const created = await tx.rfq.create({ data: { companyId: user.companyId, projectId, rfqNumber: `RFQ-${Date.now().toString().slice(-8)}`, sourceMaterialRequestId: dto.sourceMaterialRequestId, title: dto.title, description: dto.description, closingDate: dto.closingDate ? new Date(dto.closingDate) : undefined, createdById: user.id } })
      for (const item of dto.items) {
        if (item.costCodeId && !await tx.costCode.findFirst({ where: { id: item.costCodeId, companyId: user.companyId, projectId } })) throw new NotFoundException('Cost code not found for project')
        if (item.boqItemId && !await tx.boqItem.findFirst({ where: { id: item.boqItemId, companyId: user.companyId, projectId } })) throw new NotFoundException('BOQ item not found for project')
        if (item.materialRequestItemId && (!source || !await tx.materialRequestItem.findFirst({ where: { id: item.materialRequestItemId, materialRequestId: source.id } }))) throw new NotFoundException('Material request item not found')
        await tx.rfqItem.create({ data: { rfqId: created.id, materialRequestItemId: item.materialRequestItemId, description: item.description, specification: item.specification, unit: item.unit, quantity: this.money(item.quantity), boqItemId: item.boqItemId, costCodeId: item.costCodeId } })
      }
      for (const supplierId of dto.supplierIds ?? []) {
        if (!await tx.supplier.findFirst({ where: { id: supplierId, companyId: user.companyId } })) throw new NotFoundException('Supplier not found')
        await tx.rfqSupplier.create({ data: { rfqId: created.id, supplierId } })
      }
      await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'RFQ_CREATED', entityType: 'Rfq', entityId: created.id } })
      return created
    })
    return this.rfq(user, row.id)
  }
  async issueRfq(user: AuthenticatedUser, id: string) {
    const row = await this.rfq(user, id)
    this.allow(user, procurement)
    if (!row.items.length || !row.invitations.length) throw new ConflictException('RFQ requires items and invited suppliers')
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.rfq.updateMany({ where: { id, companyId: user.companyId, status: RfqStatus.DRAFT }, data: { status: RfqStatus.OPEN, issueDate: new Date() } })
      if (result.count !== 1) throw new ConflictException('Only draft RFQs can be issued')
      await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'RFQ_ISSUED', entityType: 'Rfq', entityId: id } })
      return tx.rfq.findUniqueOrThrow({ where: { id } })
    })
  }
  async addSupplier(user: AuthenticatedUser, id: string, supplierId: string) { const row = await this.rfq(user, id); this.allow(user, procurement); if (row.status !== RfqStatus.DRAFT) throw new ConflictException('Suppliers can only be changed on draft RFQs'); const supplier = await this.prisma.supplier.findFirst({ where: { id: supplierId, companyId: user.companyId } }); if (!supplier) throw new NotFoundException('Supplier not found'); return this.prisma.rfqSupplier.upsert({ where: { rfqId_supplierId: { rfqId: row.id, supplierId } }, update: {}, create: { rfqId: row.id, supplierId } }) }
  async removeSupplier(user: AuthenticatedUser, id: string, supplierId: string) { const row = await this.rfq(user, id); this.allow(user, procurement); if (row.status !== RfqStatus.DRAFT) throw new ConflictException('Suppliers can only be changed on draft RFQs'); await this.prisma.rfqSupplier.delete({ where: { rfqId_supplierId: { rfqId: row.id, supplierId } } }); await this.audit.record({ companyId: user.companyId, actorId: user.id, action: 'RFQ_SUPPLIER_REMOVED', entityType: 'Rfq', entityId: id, metadata: { supplierId } }); return { success: true } }
  async quotes(user: AuthenticatedUser, rfqId: string) { const row = await this.rfq(user, rfqId); return this.serialize(await this.prisma.supplierQuote.findMany({ where: { rfqId: row.id, companyId: user.companyId } })) }
  async quote(user: AuthenticatedUser, id: string) { const quote = await this.prisma.supplierQuote.findFirst({ where: { id, companyId: user.companyId } }); if (!quote) throw new NotFoundException('Quote not found'); await this.project(user, quote.projectId); return this.serialize({ ...quote, items: await this.prisma.supplierQuoteItem.findMany({ where: { supplierQuoteId: id } }) }) }
  private validateQuoteItems(items: QuoteDto['items'], rfqItems: Array<{ id: string; quantity: Prisma.Decimal }>) {
    if (!items.length || items.length !== rfqItems.length || new Set(items.map((item) => item.rfqItemId)).size !== items.length || items.some((item) => { const match = rfqItems.find((line) => line.id === item.rfqItemId); return !match || !new Prisma.Decimal(item.quantity).equals(match.quantity) || new Prisma.Decimal(item.unitRate).isNegative() })) throw new ConflictException('Quote items must match RFQ quantities')
  }
  // Round each line and tax to two decimal places using half-up rounding.
  private quoteTotals(items: QuoteDto['items'], taxRate: number) {
    const subtotal = items.reduce((sum, item) => sum.plus(new Prisma.Decimal(item.quantity).mul(item.unitRate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)), new Prisma.Decimal(0))
    const taxAmount = subtotal.mul(taxRate).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
    return { subtotal, taxAmount, total: subtotal.plus(taxAmount) }
  }
  async createQuote(user: AuthenticatedUser, rfqId: string, dto: QuoteDto) {
    this.allow(user, procurement)
    await this.rfq(user, rfqId)
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Rfq" WHERE id = ${rfqId}::uuid AND "companyId" = ${user.companyId}::uuid FOR UPDATE`
      const rfq = await tx.rfq.findFirst({ where: { id: rfqId, companyId: user.companyId } })
      if (!rfq || !([RfqStatus.OPEN, RfqStatus.QUOTES_RECEIVED, RfqStatus.EVALUATION] as RfqStatus[]).includes(rfq.status)) throw new ConflictException('RFQ must be open for quotes')
      const invitation = await tx.rfqSupplier.findFirst({ where: { rfqId, supplierId: dto.supplierId } })
      const supplier = await tx.supplier.findFirst({ where: { id: dto.supplierId, companyId: user.companyId } })
      if (!invitation || !supplier) throw new ForbiddenException('Supplier was not invited to this RFQ')
      if (await tx.supplierQuote.findFirst({ where: { companyId: user.companyId, rfqId, supplierId: dto.supplierId } })) throw new ConflictException('Supplier already has a quote for this RFQ')
      const rfqItems = await tx.rfqItem.findMany({ where: { rfqId } })
      this.validateQuoteItems(dto.items, rfqItems)
      const totals = this.quoteTotals(dto.items, dto.taxRate ?? 0)
      const quote = await tx.supplierQuote.create({ data: { companyId: user.companyId, projectId: rfq.projectId, rfqId, supplierId: dto.supplierId, quoteNumber: dto.quoteNumber ?? `Q-${randomUUID()}`, quoteDate: dto.quoteDate ? new Date(dto.quoteDate) : new Date(), validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined, currency: dto.currency ?? 'SAR', subtotal: totals.subtotal, taxAmount: totals.taxAmount, totalAmount: totals.total, deliveryDays: dto.deliveryDays, paymentTerms: dto.paymentTerms, notes: dto.notes, status: QuoteStatus.SUBMITTED } })
      await tx.supplierQuoteItem.createMany({ data: dto.items.map((item) => ({ supplierQuoteId: quote.id, rfqItemId: item.rfqItemId, quantity: new Prisma.Decimal(item.quantity), unitRate: new Prisma.Decimal(item.unitRate), lineTotal: new Prisma.Decimal(item.quantity).mul(item.unitRate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP), notes: item.notes })) })
      await tx.rfq.update({ where: { id: rfqId }, data: { status: RfqStatus.QUOTES_RECEIVED } })
      await tx.rfqSupplier.update({ where: { rfqId_supplierId: { rfqId, supplierId: dto.supplierId } }, data: { invitationStatus: 'RESPONDED', respondedAt: new Date() } })
      await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'QUOTE_CREATED', entityType: 'SupplierQuote', entityId: quote.id } })
      return quote.id
    })
    return this.quote(user, result)
  }
  async updateQuote(user: AuthenticatedUser, id: string, dto: QuotePatchDto) {
    this.allow(user, procurement)
    const existing = await this.quote(user, id)
    if (!dto.expectedUpdatedAt || !Number.isFinite(Date.parse(dto.expectedUpdatedAt))) throw new ConflictException('A valid quote version is required')
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Rfq" WHERE id = ${existing.rfqId}::uuid AND "companyId" = ${user.companyId}::uuid FOR UPDATE`
      const rfq = await tx.rfq.findFirst({ where: { id: existing.rfqId, companyId: user.companyId, projectId: existing.projectId } })
      if (!rfq || !([RfqStatus.OPEN, RfqStatus.QUOTES_RECEIVED, RfqStatus.EVALUATION] as RfqStatus[]).includes(rfq.status)) throw new ConflictException('RFQ is not open for quote updates')
      const current = await tx.supplierQuote.findFirst({ where: { id, companyId: user.companyId, rfqId: rfq.id, projectId: rfq.projectId } })
      if (!current || !([QuoteStatus.DRAFT, QuoteStatus.SUBMITTED, QuoteStatus.VALID] as QuoteStatus[]).includes(current.status)) throw new ConflictException('This quote is immutable')
      if (current.updatedAt.getTime() !== new Date(dto.expectedUpdatedAt).getTime()) throw new ConflictException('Quote has changed; refresh before editing')
      if (dto.items && dto.taxRate === undefined) throw new ConflictException('Tax rate is required when changing quote items')
      const rfqItems = await tx.rfqItem.findMany({ where: { rfqId: rfq.id } })
      if (dto.items) this.validateQuoteItems(dto.items, rfqItems)
      const totals = dto.items ? this.quoteTotals(dto.items, dto.taxRate!) : dto.taxRate === undefined ? undefined : { subtotal: current.subtotal, taxAmount: current.subtotal.mul(dto.taxRate).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP), total: current.subtotal.plus(current.subtotal.mul(dto.taxRate).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)) }
      const result = await tx.supplierQuote.update({ where: { id }, data: { updatedAt: new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1)), quoteDate: dto.quoteDate ? new Date(dto.quoteDate) : undefined, validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined, deliveryDays: dto.deliveryDays, paymentTerms: dto.paymentTerms, notes: dto.notes, subtotal: totals?.subtotal, taxAmount: totals?.taxAmount, totalAmount: totals?.total } })
      if (dto.items) {
        await tx.supplierQuoteItem.deleteMany({ where: { supplierQuoteId: id } })
        await tx.supplierQuoteItem.createMany({ data: dto.items.map((item) => ({ supplierQuoteId: id, rfqItemId: item.rfqItemId, quantity: new Prisma.Decimal(item.quantity), unitRate: new Prisma.Decimal(item.unitRate), lineTotal: new Prisma.Decimal(item.quantity).mul(item.unitRate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP), notes: item.notes })) })
      }
      await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'QUOTE_UPDATED', entityType: 'SupplierQuote', entityId: id } })
      return result
    })
    return this.serialize(updated)
  }
  async comparison(user: AuthenticatedUser, rfqId: string) { const rfq = await this.rfq(user, rfqId); const quotes = await this.prisma.supplierQuote.findMany({ where: { rfqId, companyId: user.companyId }, orderBy: { totalAmount: 'asc' } }); const items = await this.prisma.rfqItem.findMany({ where: { rfqId } }); const quoteItems = await this.prisma.supplierQuoteItem.findMany({ where: { supplierQuoteId: { in: quotes.map((q) => q.id) } } }); return this.serialize({ rfq, items, quotes, quoteItems, lowestCommercialOffer: quotes[0]?.id ?? null }) }
  async award(user: AuthenticatedUser, rfqId: string, dto: AwardDto) {
    const rfq = await this.rfq(user, rfqId)
    this.allow(user, procurement)
    return this.prisma.$transaction(async (tx) => {
      const quote = await tx.supplierQuote.findFirst({ where: { id: dto.quoteId, rfqId, companyId: user.companyId, status: { in: [QuoteStatus.SUBMITTED, QuoteStatus.VALID] }, OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }] } })
      if (!quote) throw new ConflictException('Valid quote is required')
      const updated = await tx.rfq.updateMany({ where: { id: rfq.id, companyId: user.companyId, status: { in: [RfqStatus.QUOTES_RECEIVED, RfqStatus.EVALUATION] }, awardedQuoteId: null }, data: { status: RfqStatus.AWARDED, awardedSupplierId: quote.supplierId, awardedQuoteId: quote.id } })
      if (updated.count !== 1) throw new ConflictException('RFQ cannot be awarded in its current state')
      const winningQuote = await tx.supplierQuote.updateMany({ where: { id: quote.id, rfqId, status: { in: [QuoteStatus.SUBMITTED, QuoteStatus.VALID] } }, data: { status: QuoteStatus.AWARDED } })
      if (winningQuote.count !== 1) throw new ConflictException('Quote is no longer available for award')
      await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'RFQ_AWARDED', entityType: 'Rfq', entityId: rfqId, metadata: { quoteId: quote.id } } })
      return tx.rfq.findUniqueOrThrow({ where: { id: rfqId } })
    })
  }
  async purchaseOrders(user: AuthenticatedUser, projectId: string) { await this.project(user, projectId); return this.serialize(await this.prisma.purchaseOrder.findMany({ where: { companyId: user.companyId, projectId }, orderBy: { createdAt: 'desc' } })) }
  async purchaseOrder(user: AuthenticatedUser, id: string) { const row = await this.prisma.purchaseOrder.findFirst({ where: { id, companyId: user.companyId } }); if (!row) throw new NotFoundException('Purchase order not found'); await this.project(user, row.projectId); return this.serialize({ ...row, items: await this.prisma.purchaseOrderItem.findMany({ where: { purchaseOrderId: id } }) }) }
  async createPurchaseOrder(user: AuthenticatedUser, rfqId: string) {
    const rfq = await this.rfq(user, rfqId)
    this.allow(user, procurement)
    if (rfq.status !== RfqStatus.AWARDED || !rfq.awardedQuoteId) throw new ConflictException('RFQ must be awarded first')
    const quote = await this.prisma.supplierQuote.findUnique({ where: { id: rfq.awardedQuoteId } })
    if (!quote) throw new NotFoundException('Awarded quote not found')
    const [quoteItems, rfqItems] = await Promise.all([this.prisma.supplierQuoteItem.findMany({ where: { supplierQuoteId: quote.id } }), this.prisma.rfqItem.findMany({ where: { rfqId } })])
    if (!quoteItems.length) throw new ConflictException('Awarded quote has no items')
    const po = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Rfq" WHERE id = ${rfqId}::uuid AND "companyId" = ${user.companyId}::uuid FOR UPDATE`
      const lockedRfq = await tx.rfq.findFirst({ where: { id: rfqId, companyId: user.companyId, status: RfqStatus.AWARDED, awardedQuoteId: quote.id } })
      if (!lockedRfq) throw new ConflictException('RFQ award has changed')
      const existing = await tx.purchaseOrder.findFirst({ where: { companyId: user.companyId, sourceQuoteId: quote.id, status: { not: PurchaseOrderStatus.CANCELLED } } })
      if (existing) throw new ConflictException('A purchase order already exists for this award')
      const created = await tx.purchaseOrder.create({ data: { companyId: user.companyId, projectId: rfq.projectId, poNumber: `PO-${Date.now().toString().slice(-8)}`, supplierId: quote.supplierId, sourceRfqId: rfqId, sourceQuoteId: quote.id, subtotal: quote.subtotal, taxAmount: quote.taxAmount, totalAmount: quote.totalAmount, createdById: user.id, paymentTerms: quote.paymentTerms } })
      const records = quoteItems.map((item) => { const source = rfqItems.find((rfqItem) => rfqItem.id === item.rfqItemId); if (!source) throw new ConflictException('Quote references an invalid RFQ item'); return { purchaseOrderId: created.id, description: source.description, unit: source.unit, quantity: item.quantity, unitRate: item.unitRate, lineTotal: item.lineTotal, costCodeId: source.costCodeId, boqItemId: source.boqItemId, orderedQuantity: item.quantity } })
      await tx.purchaseOrderItem.createMany({ data: records })
      await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'PO_CREATED', entityType: 'PurchaseOrder', entityId: created.id } })
      return created
    })
    return this.purchaseOrder(user, po.id)
  }
  async submitPurchaseOrder(user: AuthenticatedUser, id: string) {
    const po = await this.purchaseOrder(user, id)
    this.allow(user, procurement)
    if (po.status !== PurchaseOrderStatus.DRAFT) throw new ConflictException('Only draft POs can be submitted')
    const company = await this.prisma.company.findUnique({ where: { id: user.companyId }, select: { settings: true } })
    const configuredPolicy = (company?.settings as { purchaseOrderApproval?: PurchaseOrderApprovalPolicy } | null)?.purchaseOrderApproval
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PurchaseOrder" WHERE id = ${id}::uuid AND "companyId" = ${user.companyId}::uuid FOR UPDATE`
      const current = await tx.purchaseOrder.findFirst({ where: { id, companyId: user.companyId } })
      if (!current || current.status !== PurchaseOrderStatus.DRAFT) throw new ConflictException('Only draft POs can be submitted')
      const existing = await tx.approvalInstance.findFirst({ where: { companyId: user.companyId, entityType: 'PurchaseOrder', entityId: id, status: 'PENDING' } })
      if (existing) throw new ConflictException('Purchase order already has a pending approval')
      const roles = approvalRolesForPurchaseOrder(Number(current.totalAmount), configuredPolicy)
      // Workflows are immutable per role sequence: a later PO must not change the
      // steps of an approval instance already awaiting a decision.
      const workflowName = `Purchase Order Approval: ${roles.join(' > ')}`
      const workflow = await tx.approvalWorkflow.upsert({ where: { companyId_entityType_name: { companyId: user.companyId, entityType: 'PurchaseOrder', name: workflowName } }, update: {}, create: { companyId: user.companyId, entityType: 'PurchaseOrder', name: workflowName } })
      const steps = []
      for (let index = 0; index < roles.length; index++) steps.push(await tx.approvalStep.upsert({ where: { workflowId_stepNumber: { workflowId: workflow.id, stepNumber: index + 1 } }, update: {}, create: { workflowId: workflow.id, stepNumber: index + 1, role: roles[index], name: `${roles[index].replaceAll('_', ' ')} approval` } }))
      const pending = await tx.purchaseOrder.update({ where: { id }, data: { status: PurchaseOrderStatus.PENDING_APPROVAL } })
      await tx.approvalInstance.create({ data: { companyId: user.companyId, projectId: current.projectId, entityType: 'PurchaseOrder', entityId: id, workflowId: workflow.id, currentStepId: steps[0].id } })
      await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'PO_SUBMITTED', entityType: 'PurchaseOrder', entityId: id, metadata: { approvalSteps: roles } } })
      return pending
    })
    return this.serialize(updated)
  }
  async issuePurchaseOrder(user: AuthenticatedUser, id: string) { const po = await this.purchaseOrder(user, id); this.allow(user, procurement); if (po.status !== PurchaseOrderStatus.APPROVED) throw new ConflictException('PO must be approved before issue'); const updated = await this.prisma.$transaction(async (tx) => { const current = await tx.purchaseOrder.findFirst({ where: { id, companyId: user.companyId } }); if (!current || current.status !== PurchaseOrderStatus.APPROVED) throw new ConflictException('PO must be approved before issue'); const issued = await tx.purchaseOrder.update({ where: { id }, data: { status: PurchaseOrderStatus.ISSUED, issuedAt: new Date() } }); await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'PO_ISSUED', entityType: 'PurchaseOrder', entityId: id } }); return issued }); return this.serialize(updated) }
  async closePurchaseOrder(user: AuthenticatedUser, id: string) { const po = await this.purchaseOrder(user, id); this.allow(user, procurement); if (po.status !== PurchaseOrderStatus.RECEIVED) throw new ConflictException('Only fully received POs can be closed'); const updated = await this.prisma.purchaseOrder.update({ where: { id }, data: { status: PurchaseOrderStatus.CLOSED, closedAt: new Date() } }); await this.audit.record({ companyId: user.companyId, actorId: user.id, action: 'PO_CLOSED', entityType: 'PurchaseOrder', entityId: id }); return this.serialize(updated) }
  async receipts(user: AuthenticatedUser, projectId: string) { await this.project(user, projectId); return this.serialize(await this.prisma.goodsReceipt.findMany({ where: { companyId: user.companyId, projectId }, orderBy: { createdAt: 'desc' } })) }
  async receipt(user: AuthenticatedUser, id: string) { const row = await this.prisma.goodsReceipt.findFirst({ where: { id, companyId: user.companyId } }); if (!row) throw new NotFoundException('Goods receipt not found'); await this.project(user, row.projectId); return this.serialize({ ...row, items: await this.prisma.goodsReceiptItem.findMany({ where: { goodsReceiptId: id } }) }) }
  async createReceipt(user: AuthenticatedUser, poId: string, dto: ReceiptDto) {
    const po = await this.purchaseOrder(user, poId)
    this.allow(user, [SystemRole.STOREKEEPER, SystemRole.SITE_ENGINEER, SystemRole.ADMIN, SystemRole.OWNER_EXECUTIVE])
    if (![PurchaseOrderStatus.ISSUED, PurchaseOrderStatus.PARTIALLY_RECEIVED].includes(po.status)) throw new ConflictException('PO is not open for receiving')
    if (!dto.items.length) throw new ConflictException('At least one receipt item is required')
    if (new Set(dto.items.map((item) => item.purchaseOrderItemId)).size !== dto.items.length) throw new ConflictException('Duplicate purchase order items are not permitted')
    if (dto.siteId) { const site = await this.prisma.site.findFirst({ where: { id: dto.siteId, companyId: user.companyId, projectId: po.projectId } }); if (!site) throw new NotFoundException('Site not found for purchase order project') }
    const receipt = await this.prisma.$transaction(async (tx) => {
      // Serialize receipts for this order so concurrent requests re-read committed quantities.
      await tx.$queryRaw`SELECT id FROM "PurchaseOrder" WHERE id = ${poId}::uuid AND "companyId" = ${user.companyId}::uuid FOR UPDATE`
      const currentPo = await tx.purchaseOrder.findFirst({ where: { id: poId, companyId: user.companyId } })
      if (!currentPo || !([PurchaseOrderStatus.ISSUED, PurchaseOrderStatus.PARTIALLY_RECEIVED] as PurchaseOrderStatus[]).includes(currentPo.status)) throw new ConflictException('PO is not open for receiving')
      const lines = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: poId } })
      const postedReceipts = await tx.goodsReceipt.findMany({ where: { purchaseOrderId: poId, status: GoodsReceiptStatus.POSTED }, select: { id: true } })
      const priorItems = postedReceipts.length ? await tx.goodsReceiptItem.findMany({ where: { goodsReceiptId: { in: postedReceipts.map((entry) => entry.id) } }, select: { purchaseOrderItemId: true, acceptedQuantity: true } }) : []
      for (const item of dto.items) { const line = lines.find((candidate) => candidate.id === item.purchaseOrderItemId); if (!line) throw new NotFoundException('PO item not found'); const alreadyReceived = priorItems.filter((previous) => previous.purchaseOrderItemId === item.purchaseOrderItemId).reduce((sum, previous) => sum.plus(previous.acceptedQuantity), new Prisma.Decimal(0)); if (new Prisma.Decimal(item.receivedQuantity).greaterThan(new Prisma.Decimal(line.orderedQuantity).minus(alreadyReceived))) throw new ConflictException('Receipt exceeds remaining PO quantity'); if (!new Prisma.Decimal(item.acceptedQuantity).plus(item.rejectedQuantity).equals(item.receivedQuantity)) throw new ConflictException('Accepted and rejected quantities must equal received quantity') }
      const created = await tx.goodsReceipt.create({ data: { companyId: user.companyId, projectId: currentPo.projectId, siteId: dto.siteId, purchaseOrderId: poId, receiptNumber: `GRN-${Date.now().toString().slice(-8)}`, supplierId: currentPo.supplierId, receivedDate: dto.receivedDate ? new Date(dto.receivedDate) : new Date(), receivedById: user.id, status: GoodsReceiptStatus.POSTED, deliveryNoteNumber: dto.deliveryNoteNumber, notes: dto.notes } })
      await tx.goodsReceiptItem.createMany({ data: dto.items.map((item) => ({ goodsReceiptId: created.id, purchaseOrderItemId: item.purchaseOrderItemId, receivedQuantity: this.money(item.receivedQuantity), acceptedQuantity: this.money(item.acceptedQuantity), rejectedQuantity: this.money(item.rejectedQuantity), notes: item.notes })) })
      for (const item of dto.items) await tx.purchaseOrderItem.update({ where: { id: item.purchaseOrderItemId }, data: { receivedQuantity: { increment: this.money(item.acceptedQuantity) } } })
      const finalReceiptItems = [...priorItems, ...dto.items.map((item) => ({ purchaseOrderItemId: item.purchaseOrderItemId, acceptedQuantity: this.money(item.acceptedQuantity) }))]
      const complete = lines.every((line) => finalReceiptItems.filter((item) => item.purchaseOrderItemId === line.id).reduce((sum, item) => sum.plus(item.acceptedQuantity), new Prisma.Decimal(0)).greaterThanOrEqualTo(line.orderedQuantity))
      await tx.purchaseOrder.update({ where: { id: poId }, data: { status: complete ? PurchaseOrderStatus.RECEIVED : PurchaseOrderStatus.PARTIALLY_RECEIVED } })
      await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'GOODS_RECEIPT_POSTED', entityType: 'GoodsReceipt', entityId: created.id } })
      return { ...created, items: dto.items }
    })
    return this.serialize(receipt)
  }
  async expenses(user: AuthenticatedUser, projectId: string) { await this.project(user, projectId); return this.serialize(await this.prisma.expense.findMany({ where: { companyId: user.companyId, projectId }, orderBy: { expenseDate: 'desc' } })) }
  async expense(user: AuthenticatedUser, id: string) { const row = await this.prisma.expense.findFirst({ where: { id, companyId: user.companyId } }); if (!row) throw new NotFoundException('Expense not found'); await this.project(user, row.projectId); return this.serialize(row) }
  async createExpense(user: AuthenticatedUser, projectId: string, dto: ExpenseDto) { await this.project(user, projectId); const row = await this.prisma.expense.create({ data: { companyId: user.companyId, projectId, siteId: dto.siteId, expenseNumber: `EXP-${Date.now().toString().slice(-8)}`, costCodeId: dto.costCodeId, category: dto.category, description: dto.description, amount: this.money(dto.amount), taxAmount: this.money(dto.taxAmount), expenseDate: new Date(dto.expenseDate), payee: dto.payee, createdById: user.id, attachmentRef: dto.attachmentRef } }); await this.audit.record({ companyId: user.companyId, actorId: user.id, action: 'EXPENSE_CREATED', entityType: 'Expense', entityId: row.id }); return this.serialize(row) }
  async updateExpense(user: AuthenticatedUser, id: string, dto: ExpenseDto) { const current = await this.expense(user, id); if (current.status !== ExpenseStatus.DRAFT) throw new ConflictException('Only draft expenses can be edited'); const row = await this.prisma.expense.update({ where: { id }, data: { category: dto.category, description: dto.description, amount: this.money(dto.amount), taxAmount: this.money(dto.taxAmount), expenseDate: new Date(dto.expenseDate), payee: dto.payee, costCodeId: dto.costCodeId } }); return this.serialize(row) }
  async submitExpense(user: AuthenticatedUser, id: string) { const row = await this.expense(user, id); if (row.status !== ExpenseStatus.DRAFT) throw new ConflictException('Only draft expenses can be submitted'); const updated = await this.prisma.$transaction(async (tx) => { const current = await tx.expense.findFirst({ where: { id, companyId: user.companyId } }); if (!current || current.status !== ExpenseStatus.DRAFT) throw new ConflictException('Only draft expenses can be submitted'); const existing = await tx.approvalInstance.findFirst({ where: { companyId: user.companyId, entityType: 'Expense', entityId: id, status: 'PENDING' } }); if (existing) throw new ConflictException('Expense already has a pending approval'); const workflow = await tx.approvalWorkflow.upsert({ where: { companyId_entityType_name: { companyId: user.companyId, entityType: 'Expense', name: 'Expense Approval' } }, update: {}, create: { companyId: user.companyId, entityType: 'Expense', name: 'Expense Approval' } }); const step = await tx.approvalStep.upsert({ where: { workflowId_stepNumber: { workflowId: workflow.id, stepNumber: 1 } }, update: {}, create: { workflowId: workflow.id, stepNumber: 1, role: SystemRole.PROJECT_MANAGER, name: 'Project Manager approval' } }); const pending = await tx.expense.update({ where: { id }, data: { status: ExpenseStatus.PENDING_APPROVAL } }); await tx.approvalInstance.create({ data: { companyId: user.companyId, projectId: current.projectId, entityType: 'Expense', entityId: id, workflowId: workflow.id, currentStepId: step.id } }); await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'EXPENSE_SUBMITTED', entityType: 'Expense', entityId: id } }); return pending }); return this.serialize(updated) }
  async postExpense(user: AuthenticatedUser, id: string) { const row = await this.expense(user, id); this.allow(user, [SystemRole.FINANCE, SystemRole.ADMIN, SystemRole.OWNER_EXECUTIVE]); if (row.status !== ExpenseStatus.APPROVED) throw new ConflictException('Expense must be approved before posting'); const updated = await this.prisma.$transaction(async (tx) => { const current = await tx.expense.findFirst({ where: { id, companyId: user.companyId } }); if (!current || current.status !== ExpenseStatus.APPROVED) throw new ConflictException('Expense must be approved before posting'); const posted = await tx.expense.update({ where: { id }, data: { status: ExpenseStatus.POSTED } }); await tx.auditEvent.create({ data: { companyId: user.companyId, actorId: user.id, action: 'EXPENSE_POSTED', entityType: 'Expense', entityId: id } }); return posted }); return this.serialize(updated) }
  async subcontractors(user: AuthenticatedUser) { return this.serialize(await this.prisma.subcontractor.findMany({ where: { companyId: user.companyId }, orderBy: { name: 'asc' } })) }
  async createSubcontractor(user: AuthenticatedUser, dto: SubcontractorDto) { this.allow(user, elevated); return this.serialize(await this.prisma.subcontractor.create({ data: { companyId: user.companyId, ...dto } })) }
}
