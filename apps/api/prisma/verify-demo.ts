import { PrismaClient } from '@prisma/client'
import { DocumentStorageService } from '../src/operations/document-storage.service'

const url = process.env.MASAR_DEMO_DATABASE_URL
if (!url) throw new Error('MASAR_DEMO_DATABASE_URL is required')
const target = new URL(url)
if (target.hostname !== '127.0.0.1' || target.port !== '55440' || target.pathname !== '/masar_demo') throw new Error('Refusing a non-demo database')
const prisma = new PrismaClient({ datasources: { db: { url } } })

async function main() {
  const [db] = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`
  if (db.name !== 'masar_demo') throw new Error('Refusing a non-demo database')
  const company = await prisma.company.findUniqueOrThrow({ where: { slug: 'masar-demo' } })
  const requests = await prisma.materialRequest.findMany({ where: { companyId: company.id, purpose: { startsWith: 'DEMO STORY - ' } } })
  const rfqs = await prisma.rfq.findMany({ where: { companyId: company.id, title: { startsWith: 'DEMO STORY - ' } } })
  const quotes = await prisma.supplierQuote.count({ where: { rfqId: { in: rfqs.map((r) => r.id) } } })
  const order = await prisma.purchaseOrder.findFirstOrThrow({ where: { companyId: company.id, sourceQuoteId: { in: (await prisma.supplierQuote.findMany({ where: { rfqId: { in: rfqs.map((r) => r.id) } }, select: { id: true } })).map((q) => q.id) } } })
  const receipts = await prisma.goodsReceipt.findMany({ where: { purchaseOrderId: order.id } })
  const receiptItems = await prisma.goodsReceiptItem.findMany({ where: { goodsReceiptId: { in: receipts.map((r) => r.id) } } })
  const expenses = await prisma.expense.findMany({ where: { companyId: company.id, description: { startsWith: 'DEMO STORY - ' } } })
  const approved = await prisma.approvalInstance.count({ where: { companyId: company.id, entityId: { in: [...requests.map((r) => r.id), order.id, ...expenses.map((e) => e.id)] }, status: 'APPROVED' } })
  const counts = { requests: requests.length, rfqs: rfqs.length, quotes, orders: 1, receipts: receipts.length, expenses: expenses.length, approved }
  if (JSON.stringify(counts) !== JSON.stringify({ requests: 3, rfqs: 2, quotes: 4, orders: 1, receipts: 2, expenses: 2, approved: 4 })) throw new Error(`Unexpected demo story counts: ${JSON.stringify(counts)}`)
  if (order.status !== 'RECEIVED' || !order.totalAmount.equals(11000) || receiptItems.reduce((sum, item) => sum + Number(item.acceptedQuantity), 0) !== 40 || !expenses.some((e) => e.status === 'POSTED' && e.amount.equals(3200) && e.taxAmount.equals(480)) || !expenses.some((e) => e.status === 'APPROVED')) throw new Error('Demo story financial or workflow state is inconsistent')
  const contractor = await prisma.subcontractor.findMany({ where: { companyId: company.id, code: 'DEMO-SUB-01' } })
  const contracts = await prisma.subcontract.findMany({ where: { companyId: company.id, contractNumber: 'DEMO-SC-01' } })
  const progress = await prisma.progressUpdate.findMany({ where: { companyId: company.id, notes: 'DEMO STORY - foundation measurement' } })
  const documents = await prisma.document.findMany({ where: { companyId: company.id, name: 'DEMO Foundation Site Note.txt' } })
  if (contractor.length !== 1 || contracts.length !== 1 || contracts[0].subcontractorId !== contractor[0].id || progress.length !== 1 || !progress[0].boqItemId || documents.length !== 1) throw new Error('Demo supporting fixtures missing or duplicated')
  const binary = await new DocumentStorageService().read(documents[0].storageKey, documents[0].companyId, documents[0].projectId)
  if (!binary.toString('utf8').includes('Synthetic MASAR demo')) throw new Error('Demo document content is unavailable')
  console.log(JSON.stringify(counts))
  console.log('Supporting fixtures: one subcontractor, contract, BOQ-linked progress update and readable document.')
}
main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(() => prisma.$disconnect())
