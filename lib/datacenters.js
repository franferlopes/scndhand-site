// Networks that belong to cloud and hosting companies. A "visitor" from one of these
// is almost always an automated browser (link checkers, security scanners, AI agents,
// uptime tools) that runs the page's JavaScript, so it would otherwise count as a person.
// Jan 2027: on scndhand.com these were more than half of all "people".
// Deliberately NOT listed: Cloudflare, Akamai and Fastly. Apple's iCloud Private Relay
// and Cloudflare WARP send real people through them.
const DATACENTER = /\b(google llc|amazon|microsoft|hetzner|ovh|digitalocean|linode|oracle|palo alto|hostroyale|code200|scaleway|netcup|latitude\.sh|fly\.io|worldstream|hostpapa|contabo|vultr|choopa|tencent|alibaba|m247|datacamp|leaseweb|facebook|servers\.com|g-core|hostinger|ionos)\b/i;

function isDatacenter(network) {
  return typeof network === 'string' && DATACENTER.test(network);
}

export { isDatacenter, DATACENTER };
