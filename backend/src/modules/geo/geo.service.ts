import { Injectable, Logger } from '@nestjs/common';
import * as http from 'http';
import * as https from 'https';
import { URL } from 'url';

@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);

  async resolveRedirect(urlString: string, maxHops = 6): Promise<string | null> {
    try {
      let current = new URL(urlString);
      for (let i = 0; i < maxHops; i++) {
        const client = current.protocol === 'https:' ? https : http;
        const opts = {
          method: 'HEAD',
          headers: { 'User-Agent': 'isp-monitoring/geo-resolver' },
        } as http.RequestOptions;

        const final = await new Promise<string | null>((resolve) => {
          const req = client.request(current, opts, (res) => {
            const code = res.statusCode ?? 0;
            const loc = (res.headers.location as string) || '';
            if (code >= 300 && code < 400 && loc) {
              try {
                const next = new URL(loc, current);
                current = next;
                resolve(null);
              } catch (e) {
                resolve(null);
              }
            } else {
              resolve(current.toString());
            }
          });
          req.on('error', () => resolve(null));
          req.end();
        });
        if (final) return final;
      }
      return current.toString();
    } catch (e) {
      this.logger.warn(`resolveRedirect failed for ${urlString}: ${String(e)}`);
      return null;
    }
  }
}
