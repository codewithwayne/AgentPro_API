import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { StorageService } from './storage.service';

const URL_FIELDS = ['photoUrl', 'url', 'fileUrl','logoUrl'];
const PRIVATE_PREFIXES = ['/candidates/photos/', '/candidates/documents/','/companies/logos/'];
const EXPIRES_IN = 900; // 15 minutes

const isPrivatePath = (v: unknown): v is string =>
  typeof v === 'string' && PRIVATE_PREFIXES.some((p) => v.startsWith(p));

/**
 * Responses: turns stored private paths into temporary R2 links.
 * Requests: ignores storage paths and signed links sent back by the client,
 * so they are never saved (files are set only through the upload endpoints).
 */
@Injectable()
export class SignedUrlInterceptor implements NestInterceptor {
  constructor(private readonly storage: StorageService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    this.cleanRequest(context.switchToHttp().getRequest()?.body);
    return next.handle().pipe(mergeMap((data) => this.signResponse(data)));
  }

  private cleanRequest(body: any): void {
    if (!body || typeof body !== 'object') return;
    delete body.documents;
    for (const field of URL_FIELDS) {
      const v = body[field];
      if (
        isPrivatePath(v) ||
        (typeof v === 'string' && v.includes('.r2.cloudflarestorage.com'))
      ) {
        delete body[field];
      }
    }
  }

  private async signResponse(data: any): Promise<any> {
    if (!data || typeof data !== 'object') return data;
    if (data instanceof StreamableFile || Buffer.isBuffer(data)) return data;
    // Same conversion Nest applies when sending: turns Mongoose documents into plain objects
    return this.walk(JSON.parse(JSON.stringify(data)));
  }

  private async walk(node: any): Promise<any> {
    if (!node || typeof node !== 'object') return node;
    for (const [field, value] of Object.entries(node)) {
      if (URL_FIELDS.includes(field) && isPrivatePath(value)) {
        node[field] = await this.storage.getSignedViewUrl(value, EXPIRES_IN);
      } else {
        await this.walk(value);
      }
    }
    return node;
  }
}