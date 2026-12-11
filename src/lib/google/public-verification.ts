import 'server-only';

import { lookup, Resolver } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import sanitizeHtml from 'sanitize-html';
import { cloudflareAccess, cloudflareZone, writeCloudflarePreview } from '@/lib/integrations/cloudflare';
import { dnsPreviewHash, previewDns } from '@/lib/integrations/dns';
import { isDomain, searchDnsRecord } from '@/lib/integrations/fields';
import { IntegrationError, withIntegrationOperation, type IntegrationRecord } from '@/lib/integrations/store';

const blocked = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) blocked.addSubnet(network, bits, 'ipv4');
for (const [network, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) {
  blocked.addSubnet(network, bits, 'ipv6');
}
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

export function isPublicVerificationAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  return family === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

async function publicHtml(url: URL, signal: AbortSignal, redirects = 0): Promise<string> {
  if (!['http:', 'https:'].includes(url.protocol) || !isDomain(url.hostname) || url.port || url.username || url.password
    || /\.(localhost|local|internal)$/.test(url.hostname)) {
    throw new IntegrationError('Use a publicly reachable HTTP or HTTPS website URL.');
  }
  const addresses = await new Promise<Awaited<ReturnType<typeof lookupAll>>>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    void lookupAll(url.hostname).then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
  const address = addresses.find(({ address }) => isPublicVerificationAddress(address));
  if (!address || addresses.some(({ address }) => !isPublicVerificationAddress(address))) {
    throw new IntegrationError('The website must resolve to public IP addresses.');
  }
  const result = await new Promise<{ html?: string; location?: string }>((resolve, reject) => {
    const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = request(url, {
      signal, agent: false, family: address.family,
      headers: { Accept: 'text/html', 'Accept-Encoding': 'identity' },
      // Connect only to the address we checked, retaining the URL hostname for TLS and Host.
      lookup: (_host, _options, done) => done(null, address.address, address.family),
    }, (response) => {
      response.on('error', reject);
      if ([301, 302, 303, 307, 308].includes(response.statusCode ?? 0) && response.headers.location) {
        resolve({ location: response.headers.location });
        response.destroy();
        return;
      }
      if (response.statusCode !== 200 || !/^text\/html\b/i.test(response.headers['content-type'] ?? '')) {
        reject(new IntegrationError('The URL did not return a public HTML page.'));
        response.destroy();
        return;
      }
      response.setEncoding('utf8');
      let html = '';
      response.on('data', (chunk: string) => {
        html += chunk;
        if (/<\/head\s*>/i.test(html) || html.length >= 262_144) {
          resolve({ html: html.slice(0, 262_144) });
          response.destroy();
        }
      });
      response.on('end', () => resolve({ html }));
    });
    req.on('error', reject);
    req.end();
  });
  if (!result.location) return result.html ?? '';
  const target = new URL(result.location, url);
  if (redirects >= 3 || url.protocol === 'https:' && target.protocol !== 'https:') {
    throw new IntegrationError('The verification URL redirected too many times or redirected to an insecure page.');
  }
  return publicHtml(target, signal, redirects + 1);
}

function lookupAll(hostname: string) {
  return lookup(hostname, { all: true });
}

function headContains(html: string, matches: (name: string, attributes: Record<string, string>) => boolean) {
  let detected = false;
  const stack: string[] = [];
  sanitizeHtml(html, {
    onOpenTag(name, attributes) {
      if (stack.at(-1) === 'head' && matches(name, attributes)) detected = true;
      stack.push(name);
    },
    onCloseTag() { stack.pop(); },
  });
  return detected;
}

export function hasVerificationMeta(html: string, token: string) {
  return headContains(html, (name, attributes) => name === 'meta'
    && attributes.name === 'google-site-verification' && attributes.content === token);
}

export async function checkTrackingTag(site: URL | null, measurementId: string) {
  if (!site || !measurementId) throw new IntegrationError('Save the public website URL and Measurement ID first.');
  try {
    const html = await publicHtml(site, AbortSignal.timeout(6_000));
    const detected = headContains(html, (name, attributes) => name === 'script' && attributes.id === 'site-ga4'
      && attributes.src === '/google-analytics.js' && attributes['data-measurement-id'] === measurementId);
    return { message: detected ? 'Tracking script detected. Open Realtime or DebugView in Google Analytics to confirm collection.'
      : 'The configured tracking script was not detected. Check the public website URL and refresh after saving.' };
  } catch (error) {
    if (error instanceof IntegrationError) throw error;
    throw new IntegrationError('Could not reach the public site to check the tracking tag.', 502);
  }
}

async function verificationVisible(record: IntegrationRecord) {
  if (record.config.method === 'meta') {
    return hasVerificationMeta(await publicHtml(new URL(record.config.property), AbortSignal.timeout(6_000)), record.config.token);
  }
  const dns = searchDnsRecord(record.config);
  if (!dns) throw new IntegrationError('Save the DNS record supplied by Google first.');
  const resolver = new Resolver({ timeout: 2_000, tries: 1 });
  const normalize = (value: string) => value.toLowerCase().replace(/\.$/, '');
  try {
    if (dns.type === 'CNAME') return (await resolver.resolveCname(dns.name)).some((target) => normalize(target) === normalize(dns.content));
    return (await resolver.resolveTxt(dns.name)).some((chunks) => chunks.join('') === dns.content);
  } catch (error) {
    if (['ENODATA', 'ENOTFOUND'].includes((error as NodeJS.ErrnoException).code ?? '')) return false;
    throw new IntegrationError('Could not check public DNS. Try again after DNS propagation.', 502);
  }
}

export function basicVerificationAction(revision: string, action: 'check-record' | 'preview-record' | 'apply-record', approval: string) {
  return withIntegrationOperation('search-console', revision, async (record, update) => {
    if (!record.verificationEnabled && !(record.enabled && record.verificationEnabled === undefined)
      || !record.config.property || !record.config.token) throw new IntegrationError('Save the ownership verification configuration first.');
    if (action === 'check-record') {
      const checkedAt = new Date();
      try {
        const visible = await verificationVisible(record);
        const status = visible ? 'detected' : 'awaiting';
        await update({ verificationCheck: { status, checkedAt } });
        return { message: visible ? 'Verification record detected. Finish verification in Google Search Console.'
          : 'The verification record is not visible yet. Check your settings and allow time for DNS propagation.' };
      } catch (error) {
        await update({ verificationCheck: { status: 'error', checkedAt } });
        throw error instanceof IntegrationError ? error : new IntegrationError('Could not reach the public verification page. Check the URL and try again.', 502);
      }
    }

    const dns = searchDnsRecord(record.config);
    if (!dns) throw new IntegrationError('Save a DNS verification record first.');
    const access = await cloudflareAccess(record);
    if (!access) throw new IntegrationError('Configure Cloudflare first.');
    const zone = await cloudflareZone(access, dns.name, record.config.zoneId);
    const changes = await previewDns(access.token, [{ zone, records: [dns] }]);
    const binding = 'basic:' + access.version;
    if (action === 'preview-record') {
      const hash = dnsPreviewHash(record, changes, binding);
      await update({ previewHash: hash });
      return { dnsPreview: { changes, approval: hash } };
    }
    if (!approval) throw new IntegrationError('Review and confirm the DNS preview before applying it.');
    await writeCloudflarePreview(access, record, changes, approval, { binding });
    await update({ previewHash: '', verificationCheck: { status: 'awaiting', checkedAt: new Date() } });
    return { message: 'DNS record saved. Once it is visible publicly, finish verification in Google Search Console.' };
  });
}
