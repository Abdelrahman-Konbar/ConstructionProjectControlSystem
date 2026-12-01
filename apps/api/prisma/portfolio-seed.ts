import { ApprovalDecision, PrismaClient, ProjectRole, SystemRole } from '@prisma/client'
import bcrypt from 'bcrypt'
import { CoreService } from '../src/core/core.service'
import { ProcurementService } from '../src/procurement/procurement.service'
import { AuditService } from '../src/common/audit.service'
import { OperationsService } from '../src/operations/operations.service'

const url = process.env.MASAR_PORTFOLIO_DATABASE_URL
const password = process.env.MASAR_PORTFOLIO_USER_PASSWORD
if (!url || !password || password.length < 12 || process.env.MASAR_PORTFOLIO_CONFIRM !== 'isolated-portfolio-only') throw new Error('Portfolio seed requires isolated target confirmation and a demo-only password')
const parsed = new URL(url)
if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || parsed.hostname !== '127.0.0.1' || parsed.port !== '55441' || parsed.pathname !== '/masar_portfolio') throw new Error('Refusing non-portfolio target')
const prisma = new PrismaClient({ datasources: { db: { url } } })
const projects = [
  ['حي النخيل السكني', 'Riyadh', 'Residential'], ['مجمع الواجهة الطبية', 'Jeddah', 'Healthcare'],
  ['واحة الأعمال المكتبية', 'Riyadh', 'Commercial'], ['مستودعات بوابة الميناء', 'Dammam', 'Logistics'],
  ['مدرسة المستقبل الأهلية', 'Khobar', 'Education'], ['مركز الروابي التجاري', 'Jeddah', 'Retail'],
  ['Riyadh North Infrastructure', 'Riyadh', 'Infrastructure'], ['Eastern Logistics Hub', 'Dammam', 'Logistics'],
  ['Palm Grove Residences', 'Jubail', 'Residential'], ['Coastal Medical Pavilion', 'Jeddah', 'Healthcare'],
  ['Desert Innovation Campus', 'Riyadh', 'Education'], ['Al Waha Offices', 'Khobar', 'Commercial'],
  ['Industrial Services Park', 'Jubail', 'Industrial'], ['Harbour Retail Plaza', 'Dammam', 'Retail'],
  ['Mountain View Housing', 'Abha', 'Residential'], ['City Utilities Upgrade', 'Riyadh', 'Infrastructure'],
] as const
const disciplines = [
  ['CIV', 'الأعمال المدنية · Civil works', 'Reinforced concrete foundations', 'm3'],
  ['STR', 'الهيكل الإنشائي · Structural', 'Reinforcing steel for structural frames', 'ton'],
  ['ARC', 'الأعمال المعمارية · Architectural', 'Blockwork and interior partitions', 'm2'],
  ['MEP', 'الأعمال الكهروميكانيكية · MEP', 'Electrical and mechanical installation', 'item'],
] as const
async function main() {
  const identity = await prisma.$queryRaw<Array<{ db: string; neon: string | null }>>`select current_database() as db, current_setting('neon.project_id', true) as neon`
  if (identity[0]?.db !== 'masar_portfolio' || identity[0]?.neon) throw new Error('Database identity is not the isolated local portfolio')
  const company = await prisma.company.upsert({ where: { slug: 'masar-portfolio' }, update: {}, create: { slug: 'masar-portfolio', name: 'شركة مسار التشييد الافتراضية · MASAR Portfolio' } })
  const hash = await bcrypt.hash(password!, 12)
  const roles = [SystemRole.ADMIN, SystemRole.OWNER_EXECUTIVE, SystemRole.PROJECT_MANAGER, SystemRole.SITE_ENGINEER, SystemRole.PROCUREMENT, SystemRole.FINANCE, SystemRole.QUANTITY_SURVEYOR, SystemRole.STOREKEEPER]
  const actors = new Map<SystemRole, { id: string; email: string; companyId: string; role: SystemRole }>()
  for (const role of roles) {
    const email = `${role.toLowerCase()}@masar-portfolio.test`
    const user = await prisma.user.upsert({ where: { email }, update: {}, create: { email, name: `Portfolio ${role.replaceAll('_', ' ')}`, passwordHash: hash } })
    await prisma.companyMembership.upsert({ where: { companyId_userId: { companyId: company.id, userId: user.id } }, update: {}, create: { companyId: company.id, userId: user.id, role } })
    actors.set(role, { id: user.id, email, companyId: company.id, role })
  }
  const actor = (role: SystemRole) => actors.get(role)!
  const audit = new AuditService(prisma as never)
  const core = new CoreService(prisma as never, audit)
  const procurement = new ProcurementService(prisma as never, audit)
  const operations = new OperationsService(prisma as never, audit)
  const subcontractors = []
  for (const [i, name] of ['أركان الأساسات', 'روافد للأعمال الكهربائية', 'Crescent MEP Services', 'Harbour Fitout Works'].entries()) {
    subcontractors.push(await prisma.subcontractor.upsert({ where: { companyId_code: { companyId: company.id, code: `PORT-SUB-${i + 1}` } }, update: {}, create: { companyId: company.id, code: `PORT-SUB-${i + 1}`, name, specialties: ['Foundations', 'Electrical', 'MEP', 'Finishes'][i] } }))
  }
  const suppliers = []
  for (const [i, name] of ['مصنع المدار للخرسانة', 'شركة ركائز للحديد', 'Gulf Electrical Supplies', 'Oasis Building Materials', 'شركة أساس للمعدات', 'North Coast Logistics'].entries()) {
    suppliers.push(await prisma.supplier.upsert({ where: { companyId_code: { companyId: company.id, code: `PORT-S${i + 1}` } }, update: {}, create: { companyId: company.id, code: `PORT-S${i + 1}`, name, category: ['Concrete', 'Steel', 'Electrical', 'Materials', 'Equipment', 'Transport'][i] } }))
  }
  for (const [index, [name, location, category]] of projects.entries()) {
    const code = `PORT-${String(index + 1).padStart(2, '0')}`
    const budgetValue = 1800000 + index * 275000
    const project = await prisma.project.upsert({ where: { companyId_code: { companyId: company.id, code } }, update: {}, create: { companyId: company.id, code, name, location, clientName: `Synthetic ${category} Client`, status: index > 13 ? 'COMPLETED' : 'ACTIVE', contractValue: budgetValue * 1.25, budgetValue, progressPercent: index > 13 ? 100 : 20 + index * 4, startDate: new Date(Date.UTC(2025, index % 12, 1)), plannedEndDate: new Date(Date.UTC(2027, index % 12, 1)) } })
    for (const role of roles.filter((r) => r !== SystemRole.ADMIN && r !== SystemRole.OWNER_EXECUTIVE)) await prisma.projectMember.upsert({ where: { projectId_userId: { projectId: project.id, userId: actor(role).id } }, update: {}, create: { projectId: project.id, userId: actor(role).id, role: role as ProjectRole } })
    const site = await prisma.site.upsert({ where: { projectId_code: { projectId: project.id, code: 'MAIN' } }, update: {}, create: { companyId: company.id, projectId: project.id, code: 'MAIN', name: `الموقع الرئيسي · ${location}`, location } })
    const boq = await prisma.boq.upsert({ where: { projectId_name: { projectId: project.id, name: 'Main BOQ' } }, update: {}, create: { companyId: company.id, projectId: project.id, name: 'Main BOQ' } })
    const version = await prisma.boqVersion.upsert({ where: { boqId_version: { boqId: boq.id, version: 1 } }, update: {}, create: { companyId: company.id, projectId: project.id, boqId: boq.id, version: 1, status: 'ACTIVE', createdById: actor(SystemRole.QUANTITY_SURVEYOR).id } })
    const budget = await prisma.budget.upsert({ where: { projectId_version: { projectId: project.id, version: 1 } }, update: {}, create: { companyId: company.id, projectId: project.id, name: 'Approved baseline', status: 'ACTIVE' } })
    const contractNumber = `PORT-SC-${String(index + 1).padStart(2, '0')}`
    if (!await prisma.subcontract.findUnique({ where: { companyId_contractNumber: { companyId: company.id, contractNumber } } })) await operations.createContract(actor(SystemRole.ADMIN), project.id, { subcontractorId: subcontractors[index % subcontractors.length].id, contractNumber, scope: 'Synthetic project execution package', contractAmount: 125000 + index * 12500, retentionPercentage: 5, status: 'ACTIVE' })
    for (const [j, [costCode, costName, description, unit]] of disciplines.entries()) {
      const cost = await prisma.costCode.upsert({ where: { companyId_projectId_code: { companyId: company.id, projectId: project.id, code: costCode } }, update: {}, create: { companyId: company.id, projectId: project.id, code: costCode, name: costName } })
      await prisma.budgetLine.upsert({ where: { budgetId_costCodeId: { budgetId: budget.id, costCodeId: cost.id } }, update: {}, create: { companyId: company.id, projectId: project.id, budgetId: budget.id, costCodeId: cost.id, original: budgetValue / 4, revised: budgetValue / 4 } })
      await prisma.boqItem.upsert({ where: { boqVersionId_code: { boqVersionId: version.id, code: costCode } }, update: {}, create: { companyId: company.id, projectId: project.id, boqVersionId: version.id, code: costCode, description, unit, contractQuantity: 100 + index * 10, contractRate: 500 + j * 125, contractValue: (100 + index * 10) * (500 + j * 125), costCodeId: cost.id } })
      const note = `${code} · ${description} site measurement`
      if (!await prisma.progressUpdate.findFirst({ where: { companyId: company.id, projectId: project.id, notes: note } })) {
        const boqItem = await prisma.boqItem.findUniqueOrThrow({ where: { boqVersionId_code: { boqVersionId: version.id, code: costCode } } })
        await operations.createProgress(actor(SystemRole.ADMIN), project.id, { siteId: site.id, boqItemId: boqItem.id, measuredQuantity: 20 + index, progressPercent: 20 + index, measuredDate: '2026-11-15', notes: note })
      }
      const purpose = `${code} · ${description}`
      if (!await prisma.materialRequest.findFirst({ where: { companyId: company.id, projectId: project.id, purpose } })) {
        await new Promise((resolve) => setTimeout(resolve, 5))
        const mr = await core.createMaterialRequest(actor(SystemRole.SITE_ENGINEER), project.id, { purpose, siteId: site.id, items: [{ description, unit, requestedQuantity: 20 + index, costCodeId: cost.id }] })
        if (j !== 0) {
          await core.submitMaterialRequest(actor(SystemRole.SITE_ENGINEER), mr.id)
          if (j >= 2) {
            const approval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityType: 'MaterialRequest', entityId: mr.id } })
            await core.decision(actor(SystemRole.PROJECT_MANAGER), approval.id, { decision: j === 3 && index % 3 === 0 ? ApprovalDecision.REJECT : ApprovalDecision.APPROVE })
          }
        }
      }
      if (index >= 14) {
        let request = await prisma.materialRequest.findFirstOrThrow({ where: { companyId: company.id, projectId: project.id, purpose } })
        if (request.status === 'DRAFT') {
          await core.submitMaterialRequest(actor(SystemRole.SITE_ENGINEER), request.id)
          request = await prisma.materialRequest.findUniqueOrThrow({ where: { id: request.id } })
        }
        if (request.status === 'PENDING_APPROVAL') {
          const approval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityType: 'MaterialRequest', entityId: request.id, status: 'PENDING' } })
          await core.decision(actor(SystemRole.PROJECT_MANAGER), approval.id, { decision: ApprovalDecision.APPROVE })
        }
        const closeout = `${code} · ${description} closeout`
        if (!await prisma.progressUpdate.findFirst({ where: { companyId: company.id, projectId: project.id, notes: closeout } })) {
          const item = await prisma.boqItem.findUniqueOrThrow({ where: { boqVersionId_code: { boqVersionId: version.id, code: costCode } } })
          await operations.createProgress(actor(SystemRole.ADMIN), project.id, { siteId: site.id, boqItemId: item.id, measuredQuantity: Number(item.contractQuantity), progressPercent: 100, measuredDate: '2026-11-30', notes: closeout })
        }
      }
      const expenseDescription = `${code} · Monthly ${['equipment hire', 'site transport', 'temporary works', 'safety supplies'][j]}`
      if (!await prisma.expense.findFirst({ where: { companyId: company.id, projectId: project.id, description: expenseDescription } })) {
        const date = new Date(); date.setUTCDate(15); date.setUTCMonth(date.getUTCMonth() - ((index * 4 + j) % 12))
        await new Promise((resolve) => setTimeout(resolve, 5))
        const expense = await procurement.createExpense(actor(SystemRole.SITE_ENGINEER), project.id, { siteId: site.id, costCodeId: cost.id, category: ['Equipment', 'Transport', 'Site works', 'Safety'][j], description: expenseDescription, amount: 7500 + index * 1300 + j * 1700, taxAmount: 0, expenseDate: date.toISOString(), payee: suppliers[(index + j) % suppliers.length].name })
        await procurement.submitExpense(actor(SystemRole.SITE_ENGINEER), expense.id)
        const approval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityType: 'Expense', entityId: expense.id } })
        for (;;) {
          const current = await prisma.approvalInstance.findUniqueOrThrow({ where: { id: approval.id } })
          if (current.status !== 'PENDING') break
          const step = await prisma.approvalStep.findUniqueOrThrow({ where: { id: current.currentStepId! } })
          const approver = actors.get(step.role)
          if (!approver) throw new Error(`No portfolio approver for ${step.role}`)
          await core.decision(approver, approval.id, { decision: ApprovalDecision.APPROVE })
        }
        await procurement.postExpense(actor(SystemRole.FINANCE), expense.id)
      }
    }
    const rfqTitle = `${code} · Structural supply package`
    const existingRfq = await prisma.rfq.findFirst({ where: { companyId: company.id, projectId: project.id, title: rfqTitle } })
    if (existingRfq && (index % 3 !== 0 || index >= 14)) {
      let existingPo = await prisma.purchaseOrder.findFirst({ where: { companyId: company.id, sourceRfqId: existingRfq.id } })
      if (!existingPo && index >= 14 && existingRfq.status !== 'AWARDED') {
        const quote = await prisma.supplierQuote.findFirstOrThrow({ where: { companyId: company.id, rfqId: existingRfq.id }, orderBy: { totalAmount: 'asc' } })
        await procurement.award(actor(SystemRole.PROCUREMENT), existingRfq.id, { quoteId: quote.id })
        const created = await procurement.createPurchaseOrder(actor(SystemRole.PROCUREMENT), existingRfq.id)
        await procurement.submitPurchaseOrder(actor(SystemRole.PROCUREMENT), created.id)
        existingPo = created
      }
      if (!existingPo) throw new Error(`Incomplete portfolio procurement story: ${code}`)
      const approval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityType: 'PurchaseOrder', entityId: existingPo.id } })
      let current = await prisma.approvalInstance.findUniqueOrThrow({ where: { id: approval.id } })
      while (current.status === 'PENDING' && current.currentStepId) {
        const step = await prisma.approvalStep.findUniqueOrThrow({ where: { id: current.currentStepId } })
        await core.decision(actor(step.role), approval.id, { decision: ApprovalDecision.APPROVE })
        current = await prisma.approvalInstance.findUniqueOrThrow({ where: { id: approval.id } })
      }
      const refreshed = await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: existingPo.id } })
      if (refreshed.status === 'APPROVED') await procurement.issuePurchaseOrder(actor(SystemRole.PROCUREMENT), refreshed.id)
      if (!await prisma.goodsReceipt.findFirst({ where: { companyId: company.id, purchaseOrderId: existingPo.id } })) {
        const poItem = await prisma.purchaseOrderItem.findFirstOrThrow({ where: { purchaseOrderId: existingPo.id } })
        await new Promise((resolve) => setTimeout(resolve, 5))
        await procurement.createReceipt(actor(SystemRole.STOREKEEPER), existingPo.id, { siteId: site.id, deliveryNoteNumber: `${code}-DN1`, items: [{ purchaseOrderItemId: poItem.id, receivedQuantity: index % 2 ? 40 : 15, acceptedQuantity: index % 2 ? 40 : 15, rejectedQuantity: 0 }] })
      }
      if (index >= 14) {
        const poItem = await prisma.purchaseOrderItem.findFirstOrThrow({ where: { purchaseOrderId: existingPo.id } })
        const remaining = Number(poItem.orderedQuantity) - Number(poItem.receivedQuantity)
        if (remaining > 0) await procurement.createReceipt(actor(SystemRole.STOREKEEPER), existingPo.id, { siteId: site.id, deliveryNoteNumber: `${code}-DN2`, items: [{ purchaseOrderItemId: poItem.id, receivedQuantity: remaining, acceptedQuantity: remaining, rejectedQuantity: 0 }] })
      }
    }
    if (!await prisma.rfq.findFirst({ where: { companyId: company.id, projectId: project.id, title: rfqTitle } })) {
      const cost = await prisma.costCode.findFirstOrThrow({ where: { companyId: company.id, projectId: project.id, code: 'STR' } })
      const rfq = await procurement.createRfq(actor(SystemRole.PROCUREMENT), project.id, { title: rfqTitle, supplierIds: suppliers.slice(0, 2).map((supplier) => supplier.id), items: [{ description: 'Structural steel delivery', unit: 'ton', quantity: 40, costCodeId: cost.id }] })
      await procurement.issueRfq(actor(SystemRole.PROCUREMENT), rfq.id)
      const quotes = []
      for (const [j, supplier] of suppliers.slice(0, 2).entries()) quotes.push(await procurement.createQuote(actor(SystemRole.PROCUREMENT), rfq.id, { supplierId: supplier.id, quoteNumber: `${code}-Q${j + 1}`, taxRate: 0, deliveryDays: 7 + j * 3, items: [{ rfqItemId: rfq.items[0].id, quantity: 40, unitRate: 2200 + index * 25 + j * 80 }] }))
      if (index % 3 !== 0 || index >= 14) {
        await procurement.award(actor(SystemRole.PROCUREMENT), rfq.id, { quoteId: quotes[0].id })
        const po = await procurement.createPurchaseOrder(actor(SystemRole.PROCUREMENT), rfq.id)
        await procurement.submitPurchaseOrder(actor(SystemRole.PROCUREMENT), po.id)
        const approval = await prisma.approvalInstance.findFirstOrThrow({ where: { entityType: 'PurchaseOrder', entityId: po.id } })
        let current = approval
        while (current.status === 'PENDING' && current.currentStepId) {
          const step = await prisma.approvalStep.findUniqueOrThrow({ where: { id: current.currentStepId } })
          await core.decision(actor(step.role), approval.id, { decision: ApprovalDecision.APPROVE })
          current = await prisma.approvalInstance.findUniqueOrThrow({ where: { id: approval.id } })
        }
        await procurement.issuePurchaseOrder(actor(SystemRole.PROCUREMENT), po.id)
        await new Promise((resolve) => setTimeout(resolve, 5))
        await procurement.createReceipt(actor(SystemRole.STOREKEEPER), po.id, { siteId: site.id, deliveryNoteNumber: `${code}-DN1`, items: [{ purchaseOrderItemId: po.items[0].id, receivedQuantity: index >= 14 || index % 2 ? 40 : 15, acceptedQuantity: index >= 14 || index % 2 ? 40 : 15, rejectedQuantity: 0 }] })
      }
    }
  }
  const counts = await Promise.all([prisma.project.count(), prisma.costCode.count(), prisma.boqItem.count(), prisma.budgetLine.count(), prisma.materialRequest.count(), prisma.approvalInstance.count(), prisma.rfq.count(), prisma.supplierQuote.count(), prisma.purchaseOrder.count(), prisma.goodsReceipt.count(), prisma.expense.count(), prisma.supplier.count(), prisma.subcontractor.count(), prisma.subcontract.count(), prisma.progressUpdate.count()])
  console.log('Portfolio fixture counts:', JSON.stringify(Object.fromEntries(['projects', 'costCodes', 'boqItems', 'budgetLines', 'requests', 'approvals', 'rfqs', 'quotes', 'orders', 'receipts', 'expenses', 'suppliers', 'subcontractors', 'subcontracts', 'progress'].map((name, i) => [name, counts[i]]))))
}
main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(() => prisma.$disconnect())
