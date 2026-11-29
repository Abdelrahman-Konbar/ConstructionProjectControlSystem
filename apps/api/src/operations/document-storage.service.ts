import { BadRequestException, Injectable, InternalServerErrorException, NotFoundException, OnModuleInit, ServiceUnavailableException } from '@nestjs/common'
import { get, put } from '@vercel/blob'
import { createHash, randomUUID } from 'crypto'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { extname, join, resolve, sep } from 'path'

export interface StoredDocument { storageKey: string; size: number }

/**
 * Binary storage stays outside PostgreSQL. Additional production providers
 * (for example S3-compatible object storage) implement this contract instead
 * of changing the document metadata/workflow layer.
 */
export interface DocumentStorageProvider {
  store(companyId: string, originalName: string, data: Buffer, projectId?: string | null): Promise<StoredDocument>
  read(storageKey: string, companyId: string, projectId?: string | null): Promise<Buffer>
}

@Injectable()
export class DocumentStorageService implements DocumentStorageProvider, OnModuleInit {
  private readonly root = resolve(process.env.DOCUMENT_STORAGE_DIR ?? join(process.cwd(), 'storage', 'documents'))

  onModuleInit() {
    const isProduction = process.env.NODE_ENV === 'production'
    const provider = process.env.DOCUMENT_STORAGE_PROVIDER ?? (isProduction ? '' : 'local')

    // A serverless/container release must opt in explicitly to local storage;
    // otherwise an unavailable object-storage configuration cannot masquerade
    // as a successful document service.
    if (provider === 'blob') {
      if (!process.env.BLOB_READ_WRITE_TOKEN && !(process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN)) throw new Error('Private Blob storage credentials are not configured.')
      return
    }
    if (isProduction && provider !== 'local') {
      throw new Error('Production document storage is not configured. Set DOCUMENT_STORAGE_PROVIDER to a supported provider.')
    }
    if (isProduction && process.env.ALLOW_LOCAL_DOCUMENT_STORAGE !== 'true') {
      throw new Error('Local document storage is disabled in production. Configure an object-storage provider or explicitly set ALLOW_LOCAL_DOCUMENT_STORAGE=true for a persistent-volume deployment.')
    }
  }

  async store(companyId: string, originalName: string, data: Buffer, projectId?: string | null): Promise<StoredDocument> {
    this.validate(originalName, data)
    const provider = process.env.DOCUMENT_STORAGE_PROVIDER ?? (process.env.NODE_ENV === 'production' ? '' : 'local')
    if (process.env.VERCEL === '1' && provider !== 'blob') {
      throw new ServiceUnavailableException('Document upload is unavailable until persistent storage is configured.')
    }
    const digest = createHash('sha256').update(data).digest('hex').slice(0, 16)
    const filename = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '_').slice(0, 160)
    const storageKey = join(companyId, projectId ?? '_company', `${Date.now()}-${randomUUID()}-${digest}-${filename}`)
    if (provider === 'blob') {
      const path = storageKey.replaceAll('\\', '/')
      await put(path, data, { access: 'private', addRandomSuffix: false, contentType: 'application/octet-stream' })
      return { storageKey: `blob:${path}`, size: data.byteLength }
    }
    if (provider !== 'local') throw new ServiceUnavailableException('Document storage is not configured.')
    const target = resolve(this.root, storageKey)
    if (!target.startsWith(this.root)) throw new InternalServerErrorException('Invalid document storage path')
    await mkdir(join(target, '..'), { recursive: true })
    await writeFile(target, data)
    return { storageKey: storageKey.replaceAll('\\', '/'), size: data.byteLength }
  }

  async read(storageKey: string, companyId: string, projectId?: string | null) {
    const isBlob = storageKey.startsWith('blob:')
    const key = isBlob ? storageKey.slice(5) : storageKey
    if (!key.startsWith(`${companyId}/`) || key.includes('..') || key.includes('\\')) throw new NotFoundException('Document file not found')
    if (isBlob) {
      if (!key.startsWith(`${companyId}/${projectId ?? '_company'}/`)) throw new NotFoundException('Document file not found')
      if (process.env.DOCUMENT_STORAGE_PROVIDER !== 'blob') throw new ServiceUnavailableException('Private document storage is not configured.')
      const result = await get(key, { access: 'private', useCache: false })
      if (!result || result.statusCode !== 200) throw new NotFoundException('Document file not found')
      return Buffer.from(await new Response(result.stream).arrayBuffer())
    }
    if (process.env.VERCEL === '1') throw new NotFoundException('Document file not found')
    const target = resolve(this.root, storageKey)
    if (!target.startsWith(`${this.root}${sep}`)) throw new NotFoundException('Document file not found')
    try { return await readFile(target) } catch { throw new NotFoundException('Document file not found') }
  }

  private validate(name: string, data: Buffer) {
    if (!data.length || data.length > 4 * 1024 * 1024) throw new BadRequestException('File must be between 1 byte and 4 MiB.')
    const ext = extname(name).toLowerCase()
    const pdf = ext === '.pdf' && data.subarray(0, 5).toString() === '%PDF-'
    const png = ext === '.png' && data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
    const jpeg = ['.jpg', '.jpeg'].includes(ext) && data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))
    const office = ['.docx', '.xlsx'].includes(ext) && data.subarray(0, 4).equals(Buffer.from('504b0304', 'hex'))
    const text = ['.txt', '.csv'].includes(ext) && !data.includes(0)
    if (!pdf && !png && !jpeg && !office && !text) throw new BadRequestException('Unsupported or invalid file type.')
  }
}
