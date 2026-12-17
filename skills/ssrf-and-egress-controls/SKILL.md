# SSRF, DNS Rebinding, and Agent Egress Controls

## Hazard

Agents with HTTP fetch, webhook, or browser tools can be coerced—via user input or indirect prompt injection—into probing loopback services (`127.0.0.0/8`, `::1`), cloud instance metadata endpoints (`169.254.169.254`), or internal RFC-1918 networks. Hostname allowlists that validate DNS only once before connecting remain vulnerable to DNS rebinding and HTTP 3xx redirects onto private addresses.

## Checklist

1. **Keep verification completely offline**: Knowledge image verification (`knolo verify`), receipt verification (`knolo receipt verify`), and KITE certificate replay must perform zero outbound network calls and never download remote packs automatically.
2. **Block private and link-local IP ranges after DNS resolution**: Resolve target addresses and reject loopback (`127.0.0.0/8`, `::1`), link-local/metadata (`169.254.0.0/16`, `fe80::/10`), RFC-1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), unique-local IPv6 (`fc00::/7`), and IPv4-mapped IPv6 equivalents (`::ffff:127.0.0.1`) at socket-connect time.
3. **Re-validate every HTTP redirect hop**: Disable blind redirect following across schemes or hosts; apply the same resolved-IP egress check on every `Location` target.
4. **Separate offline build from network publish**: Follow the build-verify-export-publish boundary so scheduled pack rebuilds never talk to registries or remote hubs unless an explicit, audited publish step is invoked.
5. **Pin transport endpoints explicitly**: When calling remote MCP or model APIs, bind explicit host allowlists and TLS verification rather than accepting arbitrary URLs from tool arguments.
